import { describe, it, expect, beforeEach } from 'vitest';
import { restoreEnvAfterEach } from '@chrischall/mcp-utils/test';
import { briefLines } from '../src/brief.js';

// A brief date is the calendar date in the USER's zone (mcp-utils briefDate);
// pin it so the expectations do not depend on the machine running them.
restoreEnvAfterEach(['MCP_USER_TZ']);
beforeEach(() => {
  process.env.MCP_USER_TZ = 'UTC';
});

// The field fallbacks in src/brief.ts, one by one. iOffice's payload shape is
// unverified in this repo, so every fallback is load-bearing: an item is
// never dropped for a missing field.
describe('briefLines', () => {
  it('reads a status object by its name and a numeric title', () => {
    expect(
      briefLines([{ title: 42, start: '2026-11-05', status: { name: 'Booked' } }], 'reservation'),
    ).toEqual(['42 — 2026-11-05 — Booked']);
  });

  it('collapses whitespace in a title so a line stays one line', () => {
    expect(briefLines([{ subject: ' Board\n  review ', startTime: null }], 'reservation')).toEqual([
      'Board review — no date — no status',
    ]);
  });

  it('reads a parseable non-ISO date as a calendar date and refuses an unparseable one', () => {
    expect(
      briefLines(
        [
          { id: 1, startDate: 'Thu, 05 Nov 2026 14:00:00 GMT' },
          { id: 2, startDate: 'someday' },
          { id: 3, startDate: true },
        ],
        'reservation',
      ),
    ).toEqual([
      'Reservation 1 — 2026-11-05 — no status',
      'Reservation 2 — no date — no status',
      'Reservation 3 — no date — no status',
    ]);
  });

  it('reports a checked-out reservation, and an item with no id or no object at all', () => {
    expect(
      briefLines([{ name: 'Desk', checkedOut: true }, 'junk', { name: '' }], 'reservation'),
    ).toEqual([
      'Desk — no date — checked out',
      'Reservation ? — no date — no status',
      'Reservation ? — no date — no status',
    ]);
  });

  it('mail falls back through its title and date fields', () => {
    expect(
      briefLines(
        {
          items: [
            { description: 'Box', dateCreated: '2026-11-01' },
            { name: 'Letter', receivedDate: '2026-11-02', status: 'delivered' },
            7,
          ],
          total: 3,
        },
        'mail',
      ),
    ).toEqual([
      'Box — 2026-11-01 — no status',
      'Letter — 2026-11-02 — delivered',
      'Mail ? — no date — no status',
    ]);
  });

  it('a stated total equal to the page is no note; a short page with no total is no note', () => {
    expect(briefLines({ results: [{ id: 1 }], totalCount: 1 }, 'mail')).toEqual([
      'Mail 1 — no date — no status',
    ]);
    expect(briefLines({ records: [{ id: 1 }] }, 'mail', 5)).toEqual([
      'Mail 1 — no date — no status',
    ]);
  });

  it('an empty page is "-- none" whatever total it states; a non-object is an error note', () => {
    expect(briefLines({ data: [], count: 0 }, 'mail')).toEqual(['-- none']);
    expect(briefLines(null, 'mail')[0]).toMatch(/^-- error: /);
  });

  // The whole line is cut to 120 chars, title first (ioffice-mcp#212): a long
  // third-party status must not push the line past the contract's limit.
  it('cuts a long title before touching a status that fits', () => {
    const [l] = briefLines(
      [{ name: 'T'.repeat(200), start: '2026-11-05', status: 'Booked' }],
      'reservation',
    );
    expect(l.length).toBe(120);
    expect(l).toMatch(/^T+… — 2026-11-05 — Booked$/);
  });

  it('cuts a long status too once the title is down to its floor', () => {
    const [l] = briefLines(
      [{ name: 'Board room', start: '2026-11-05', status: 'S'.repeat(300) }],
      'reservation',
    );
    expect(l.length).toBeLessThanOrEqual(120);
    expect(l.startsWith('Board room — 2026-11-05 — S')).toBe(true);
    expect(l.endsWith('…')).toBe(true);
  });

  it('keeps a title floor when both title and status are long', () => {
    const [l] = briefLines(
      [{ description: 'D'.repeat(200), date: '2026-11-01', status: { name: 'X'.repeat(200) } }],
      'mail',
    );
    expect(l.length).toBe(120);
    expect(l).toMatch(/^D{23}… — 2026-11-01 — X+…$/);
  });

  // An item whose own title starts with "-- " must not read as a note.
  it('escapes a title that starts with "-- " with one backslash', () => {
    expect(briefLines([{ name: '-- none', status: 'Booked' }], 'reservation')).toEqual([
      '\\-- none — no date — Booked',
    ]);
  });

  // The gateway strips one leading backslash from every item line, so a title
  // that itself starts with "\\" is escaped the same way (vibo-mcp#207).
  it('escapes a title that starts with a backslash with one more backslash', () => {
    expect(briefLines([{ name: '\\server\\share', status: 'Booked' }], 'reservation')).toEqual([
      '\\\\server\\share — no date — Booked',
    ]);
  });

  // Contract alignment with mcp-utils' briefLine/briefDate (fleet
  // centralization 2026-12): the date slot is YYYY-MM-DD, never a timestamp.
  it('writes the date slot as a YYYY-MM-DD, never a full timestamp', () => {
    expect(
      briefLines(
        [
          { id: 1, startDate: '2026-11-05T14:00:00Z' },
          { id: 2, startDate: 1762354800000 },
          { id: 3, startDate: '2026-11-05T09:30:00' },
        ],
        'reservation',
      ),
    ).toEqual([
      'Reservation 1 — 2026-11-05 — no status',
      'Reservation 2 — 2025-11-05 — no status',
      'Reservation 3 — 2026-11-05 — no status',
    ]);
  });

  it("dates an instant in the user's zone, not UTC", () => {
    process.env.MCP_USER_TZ = 'America/New_York';
    expect(briefLines([{ id: 1, startDate: '2026-11-05T02:00:00Z' }], 'reservation')).toEqual([
      'Reservation 1 — 2026-11-04 — no status',
    ]);
  });

  it('escapes a bare "--" title, which the date tail would turn into a note', () => {
    expect(briefLines([{ name: '--', status: 'Booked' }], 'reservation')).toEqual([
      '\\-- — no date — Booked',
    ]);
  });

  it('drops control characters from third-party text', () => {
    expect(briefLines([{ name: 'Desk\u0007 4B', status: 'ok\u0000' }], 'reservation')).toEqual([
      'Desk 4B — no date — ok',
    ]);
  });
});
