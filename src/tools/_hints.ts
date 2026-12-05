/**
 * `_meta.mint` hints — the mcp-host context-groups contract: which canonical
 * group a tool belongs to, what kind of ask it answers, the argument names of
 * a date range, and the everyday words its name and description lack. Inert
 * data to every other client.
 *
 * **No `subject` anywhere, on purpose.** A subject is a bounded set of the
 * PERSON's own things the server can list at start (children, properties,
 * systems). iOffice's listable sets — buildings, floors, spaces, the whole
 * tenant's user directory — are the organisation's, not the person's, and a
 * tenant's directory is neither bounded nor short. Publishing one as an enum
 * would fan an ask out across every room in the company.
 */
import { mintMeta } from '@chrischall/mcp-utils/mint';

const meta = mintMeta('work');

/** A read that looks a record up (list or get). */
export const LOOKUP_META = meta('lookup');

/** A write: create, update, delete, or a workflow step (check in, deliver, approve…). */
export const CHANGE_META = meta('change');

const RANGE = { start: 'startDate', end: 'endDate' };

/** "What's on at work?" — the person's room and desk bookings over a range. */
export const RESERVATIONS_META = meta('whats-on', {
  canonical: true,
  when: RANGE,
  aliases: ['room booking', 'desk booking', 'meeting room', 'desk', 'booking', 'reservation'],
});

/** "Anything new at work?" — mail and packages logged at the mailroom. */
export const MAIL_META = meta('whats-new', {
  canonical: true,
  when: RANGE,
  aliases: ['mail', 'package', 'packages', 'parcel', 'delivery', 'mailroom'],
});

/** Visitors expected over a range — a what's-on read, but not the canonical one. */
export const VISITORS_META = meta('whats-on', {
  when: RANGE,
  aliases: ['visitor', 'visitors', 'guest', 'guests'],
});
