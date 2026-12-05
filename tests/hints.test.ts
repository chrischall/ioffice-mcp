// `_meta.mint` context-group hints (mcp-host context groups, Phase 2a sweep).
// Asserted against the SERVED tool list, so a tool registered without a hint
// fails here rather than silently leaving its group. The contract rules
// (vocabulary, keys, aliases, subject/when naming real arguments, canonical
// only on read-only read intents, one canonical per intent, a hint on every
// tool but the healthcheck) are the mcp-utils test kit's; this file keeps the
// repo's own decisions: the intent table and the canonical reads.
import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest';
import {
  createTestHarness,
  expectMintHintContract,
  listRegisteredTools,
  mintHintReport,
  parseToolResult,
  restoreEnvAfterEach,
  type ListedTool,
} from '@chrischall/mcp-utils/test';
import type { IOfficeClient } from '../src/client.js';
import { registerAll } from './_registry.js';

async function harness(request: (...args: unknown[]) => unknown = async () => undefined) {
  const client = { request: vi.fn(request) } as unknown as IOfficeClient;
  const h = await createTestHarness(registerAll(client));
  return { h, client };
}

const OPTS = { prefix: 'io', domain: 'work' } as const;

let tools: ListedTool[];
beforeAll(async () => {
  tools = await listRegisteredTools(
    registerAll({ request: async () => undefined } as unknown as IOfficeClient),
  );
});

const mint = (name: string) =>
  (tools.find((t) => t.name === name)?._meta as { mint?: Record<string, unknown> } | undefined)
    ?.mint;

describe('_meta.mint hints', () => {
  it('meet the context-groups contract, every one in domain "work"', () => {
    expect(tools.length).toBe(53);
    expectMintHintContract(tools, OPTS);
  });

  it('declare the intents the plan chose: reads look up, writes change', () => {
    const { byIntent } = mintHintReport(tools, OPTS);
    const hinted = tools.filter((t) => t.name !== 'io_healthcheck');
    const reads = hinted.filter((t) => t.annotations?.readOnlyHint === true).map((t) => t.name);
    const writes = hinted.filter((t) => t.annotations?.readOnlyHint !== true).map((t) => t.name);
    const timed = ['io_list_reservations', 'io_list_visitors', 'io_list_mail'];
    expect(byIntent['whats-on']?.sort()).toEqual(['io_list_reservations', 'io_list_visitors']);
    expect(byIntent['whats-new']).toEqual(['io_list_mail']);
    expect(byIntent.lookup?.sort()).toEqual(reads.filter((n) => !timed.includes(n)).sort());
    expect(byIntent.change?.sort()).toEqual(writes.sort());
    expect(Object.keys(byIntent).sort()).toEqual(['change', 'lookup', 'whats-new', 'whats-on']);
  });

  it('marks exactly the two canonical reads, each taking view "brief"', () => {
    const { canonical } = mintHintReport(tools, OPTS);
    expect([...canonical].sort()).toEqual(['io_list_mail', 'io_list_reservations']);
    for (const name of canonical) {
      const view = tools.find((t) => t.name === name)?.inputSchema?.properties?.view as
        { enum?: string[] } | undefined;
      expect(view?.enum, name).toContain('brief');
    }
  });

  it('no tool claims a subject: iOffice has no bounded set of the person’s own subjects to list', () => {
    for (const t of tools) expect(mint(t.name)?.subject, t.name).toBeUndefined();
  });

  it('names the canonical reads as the plan chose them', () => {
    expect(mint('io_list_reservations')).toMatchObject({
      intent: 'whats-on',
      canonical: true,
      when: { start: 'startDate', end: 'endDate' },
    });
    expect(mint('io_list_mail')).toMatchObject({
      intent: 'whats-new',
      canonical: true,
      when: { start: 'startDate', end: 'endDate' },
    });
    expect(mint('io_list_visitors')).toMatchObject({ intent: 'whats-on' });
    expect(mint('io_list_visitors')?.canonical).toBeUndefined();
  });
});

type Envelope = { untrusted_content: boolean; note: string; data: string[] };
const LINE = /^.+ — (\d{4}-\d{2}-\d{2}|no date) — .+$/;

async function brief(tool: string, payload: unknown, args: Record<string, unknown> = {}) {
  const { h, client } = await harness(async () => payload);
  try {
    const env = parseToolResult<Envelope>(await h.callTool(tool, { view: 'brief', ...args }));
    return { env, client };
  } finally {
    await h.close();
  }
}

describe('view "brief" on the canonical reads', () => {
  restoreEnvAfterEach(['MCP_USER_TZ']);
  beforeEach(() => {
    process.env.MCP_USER_TZ = 'UTC';
  });

  it('reservations: one line per item inside the untrusted envelope', async () => {
    const { env } = await brief('io_list_reservations', [
      { id: 1, name: 'Team sync', startDate: '2026-11-05T14:00:00Z', status: 'confirmed' },
      { id: 2, name: 'Desk 4B', startDate: 1762354800000, checkedIn: true },
      { id: 3 },
    ]);
    expect(env.untrusted_content).toBe(true);
    expect(env.note).toMatch(/third parties/);
    expect(env.data).toEqual([
      'Team sync — 2026-11-05 — confirmed',
      'Desk 4B — 2025-11-05 — checked in',
      'Reservation 3 — no date — no status',
    ]);
    for (const l of env.data) {
      expect(l.length).toBeLessThanOrEqual(120);
      expect(l).toMatch(LINE);
    }
  });

  it('mail: one line per item, with its received date and status', async () => {
    const { env } = await brief('io_list_mail', {
      data: [{ id: 9, trackingNumber: '1Z999', createdDate: '2026-11-03', status: 'received' }],
    });
    expect(env.data).toEqual(['1Z999 — 2026-11-03 — received']);
  });

  it('truncates a long title so the line stays within 120 chars', async () => {
    const { env } = await brief('io_list_reservations', [
      { id: 1, name: 'x'.repeat(300), startDate: '2026-11-05', status: 'confirmed' },
    ]);
    expect(env.data[0].length).toBeLessThanOrEqual(120);
    expect(env.data[0]).toMatch(/… — 2026-11-05 — confirmed$/);
  });

  it('escapes an item title that would read as a note or lose a backslash', async () => {
    const { env } = await brief('io_list_mail', [
      { name: '-- 1 of 9 shown', status: 'received' },
      { name: '\\x', status: 'received' },
    ]);
    expect(env.data).toEqual([
      '\\-- 1 of 9 shown — no date — received',
      '\\\\x — no date — received',
    ]);
  });

  it('answers "-- none" for an empty result', async () => {
    expect((await brief('io_list_mail', [])).env.data).toEqual(['-- none']);
  });

  it('notes a full page as "-- more" (iOffice states no total)', async () => {
    const page = Array.from({ length: 2 }, (_, i) => ({ id: i + 1, name: `R${i}` }));
    const { env } = await brief('io_list_reservations', page, { limit: 2 });
    expect(env.data.at(-1)).toBe('-- more');
    expect(env.data).toHaveLength(3);
  });

  it('notes "-- N of M shown" when the payload states a total', async () => {
    const { env } = await brief('io_list_mail', { data: [{ id: 1 }], total: 4 });
    expect(env.data).toEqual(['Mail 1 — no date — no status', '-- 1 of 4 shown']);
  });

  it('a default-size page of 50 is noted as partial too', async () => {
    const page = Array.from({ length: 50 }, (_, i) => ({ id: i + 1 }));
    const { env } = await brief('io_list_mail', page);
    expect(env.data.at(-1)).toBe('-- more');
  });

  it('an unrecognised payload is an error note, never a silent empty answer', async () => {
    const { env } = await brief('io_list_reservations', { unexpected: true });
    expect(env.data).toEqual([
      '-- error: iOffice answered in a shape this brief view does not read; ask with view "full"',
    ]);
  });

  it('passes the range straight through to iOffice', async () => {
    const { client } = await brief('io_list_reservations', [], {
      startDate: '2026-11-04',
      endDate: '2026-11-05',
    });
    expect(vi.mocked(client.request).mock.calls[0]).toEqual([
      'GET',
      '/reservations?startDate=2026-11-04&endDate=2026-11-05',
    ]);
  });

  it('the other rungs are unchanged', async () => {
    const { h } = await harness(async () => [{ id: 1, photo: 'https://cdn/x.png' }]);
    try {
      const r = parseToolResult<{ data: unknown }>(
        await h.callTool('io_list_reservations', { view: 'compact' }),
      );
      expect(r.data).toEqual([{ id: 1 }]);
    } finally {
      await h.close();
    }
  });
});
