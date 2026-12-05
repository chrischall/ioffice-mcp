import {
  asArray,
  asNumber,
  briefDate,
  briefFlat,
  briefLine,
  briefNotes,
  briefViewParam,
  isRecord,
  NO_DATE,
  untrustedResult,
  type JsonRecord,
} from '@chrischall/mcp-utils';
import type { CallToolResult } from '@modelcontextprotocol/server';
import { IO_VIEWS, NOTE, UNTRUSTED_NOTE } from './view.js';

/**
 * `view: "brief"` for the two canonical reads (reservations, mail): one line
 * per item, `title — <YYYY-MM-DD | no date> — <status>`, at most 120 chars,
 * inside the untrusted-data envelope as `data: string[]` because titles are
 * text people outside this conversation wrote. A line starting `-- ` is a
 * note, not an item: `-- none`, `-- N of M shown`, `-- more`, `-- error: …`.
 * The line itself (flattening, escaping, the title-first cut) and the notes
 * are mcp-utils' `briefLine` / `briefNotes`, so they match the contract the
 * rest of the fleet answers in.
 *
 * **The field names are a best reading, not a verified shape.** This repo has
 * no captured iOffice payload (see view.ts), so each line reads the likeliest
 * fields in order and falls back to the record id, `no date` and `no status`
 * rather than dropping the item. A payload that is neither an array nor an
 * object carrying one is reported as an error note — never an empty answer.
 */

/** iOffice's page size when no `limit` is given (the list tools' own description). */
const DEFAULT_LIMIT = 50;

/** The `view` parameter of the canonical reads: the server's rungs plus `brief`. */
export const briefViewArg = () => briefViewParam(IO_VIEWS, NOTE);

/** A field as one line of text: a string, a number, or an object's `name`. */
const text = (v: unknown): string | undefined => {
  if (typeof v === 'number' && Number.isFinite(v)) return String(v);
  if (isRecord(v)) return text(v.name);
  return briefFlat(v);
};

/**
 * The date slot. `briefDate` reads ISO strings, epochs and US dates; iOffice's
 * shape is unverified, so any other string `Date.parse` understands (an
 * RFC 2822 `Thu, 05 Nov 2026 14:00:00 GMT`) is read as that instant too.
 */
function dateOf(v: unknown): string {
  const date = briefDate(v);
  if (date !== NO_DATE || typeof v !== 'string') return date;
  const t = Date.parse(v);
  return Number.isNaN(t) ? NO_DATE : briefDate(new Date(t));
}

const first = (it: JsonRecord, keys: string[]): unknown => {
  for (const k of keys) if (it[k] !== undefined && it[k] !== null) return it[k];
  return undefined;
};

export type BriefKind = 'reservation' | 'mail';

function reservationLine(it: JsonRecord): string {
  const status =
    text(it.status) ??
    (it.checkedOut === true ? 'checked out' : it.checkedIn === true ? 'checked in' : 'no status');
  return briefLine({
    title: text(first(it, ['name', 'title', 'subject'])) ?? `Reservation ${text(it.id) ?? '?'}`,
    date: dateOf(first(it, ['startDate', 'start', 'startTime'])),
    status,
  });
}

function mailLine(it: JsonRecord): string {
  return briefLine({
    title:
      text(first(it, ['name', 'trackingNumber', 'description'])) ?? `Mail ${text(it.id) ?? '?'}`,
    date: dateOf(first(it, ['receivedDate', 'createdDate', 'dateCreated', 'date'])),
    status: text(it.status) ?? 'no status',
  });
}

const LIST_KEYS = ['data', 'items', 'results', 'records'];
const TOTAL_KEYS = ['total', 'totalCount', 'count'];

/** The lines for one page of iOffice records, notes included. */
export function briefLines(data: unknown, kind: BriefKind, limit?: number): string[] {
  let items: unknown[] | undefined;
  let total: number | undefined;
  if (Array.isArray(data)) items = data;
  else if (isRecord(data)) {
    const key = LIST_KEYS.find((k) => Array.isArray(data[k]));
    if (key) items = asArray(data[key]);
    total = TOTAL_KEYS.map((k) => asNumber(data[k])).find((v) => v !== undefined);
  }
  if (!items) {
    return briefNotes([], {
      errors: ['iOffice answered in a shape this brief view does not read; ask with view "full"'],
    });
  }
  const toLine = kind === 'reservation' ? reservationLine : mailLine;
  const lines = items.map((it) => toLine(isRecord(it) ? it : {}));
  // An empty page is "-- none" whatever total it states.
  if (lines.length === 0) return briefNotes([]);
  return briefNotes(lines, {
    total,
    more: total === undefined && items.length >= (limit ?? DEFAULT_LIMIT),
  });
}

/**
 * The brief answer, fenced like every other read in this server — with this
 * server's own untrusted note (it adds the confirmToken clause), so not
 * mcp-utils' `briefResult`, whose note is `whoWrote` + the shared rule alone.
 */
export function briefResponse(data: unknown, kind: BriefKind, limit?: number): CallToolResult {
  return untrustedResult(briefLines(data, kind, limit), { note: UNTRUSTED_NOTE });
}
