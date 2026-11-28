// Entries in a time window (guide 5.2 F3 handoff window, F9 weekly digest; contract 10 reads).
// One getDocs() over circles/{cid}/entries with a range on occurredAt, newest first. getDocs()
// waits for the server when it can and returns cached data when offline (Firestore JS reference).
// A range filter and the first orderBy on the same single field are served by the automatic
// single-field index, so no composite index is needed.
import { collection, getDocs, limit, orderBy, query, Timestamp, where } from 'firebase/firestore';
import type { Entry } from '../model';
import type { DataCtx } from './ctx';
import { toEntry } from './convert';
import { MESSAGES, toDataError } from './errors';

/** Most entries one window read returns (a week of a busy circle is well under this). */
export const RANGE_MAX = 500;

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

/** F3: the "since last handoff" window never reaches back more than this. */
export const HANDOFF_MAX_HOURS = 24;
/** F3 window choices: since the last handoff (capped to 24 h), or the last 6 / 12 / 24 hours. */
export const HANDOFF_WINDOWS = ['since', 6, 12, 24] as const;
export type HandoffWindowChoice = (typeof HANDOFF_WINDOWS)[number];

/** F9 week choices: the 7 days ending now, or the 7 days before that. */
export const DIGEST_WEEKS = ['this', 'last'] as const;
export type DigestWeek = (typeof DIGEST_WEEKS)[number];
export const DIGEST_DAYS = 7;

export interface TimeWindow {
  from: Date;
  to: Date;
}

/**
 * F3 window ending at `now`. 'since' starts at the end of the last handoff, capped to the last
 * 24 h; with no handoff yet it is the last 24 h. A last-handoff time after `now` (clock skew)
 * gives an empty window that starts and ends at `now`.
 */
export function handoffWindow(
  choice: HandoffWindowChoice,
  lastHandoff: Date | null,
  now: Date,
): TimeWindow {
  const to = now.getTime();
  const hours = choice === 'since' ? HANDOFF_MAX_HOURS : choice;
  const cap = to - hours * HOUR_MS;
  if (choice !== 'since' || !lastHandoff || !Number.isFinite(lastHandoff.getTime())) {
    return { from: new Date(cap), to: new Date(to) };
  }
  const from = Math.min(Math.max(lastHandoff.getTime(), cap), to);
  return { from: new Date(from), to: new Date(to) };
}

/**
 * F9 7-day window. 'this' = the 7 days ending now; 'last' = the 7 days before that, ending 1 ms
 * before this week starts so the two never share an entry. weekStart = window.from.
 */
export function digestWindow(week: DigestWeek, now: Date): TimeWindow {
  const thisFrom = now.getTime() - DIGEST_DAYS * DAY_MS;
  if (week === 'this') return { from: new Date(thisFrom), to: new Date(now.getTime()) };
  return { from: new Date(thisFrom - DIGEST_DAYS * DAY_MS), to: new Date(thisFrom - 1) };
}

/** Whole number in 1..RANGE_MAX (bad input -> RANGE_MAX). */
export function clampMax(max: number): number {
  if (!Number.isFinite(max)) return RANGE_MAX;
  return Math.min(RANGE_MAX, Math.max(1, Math.floor(max)));
}

/**
 * Entries with from <= occurredAt <= to, newest first, at most `max`. Malformed docs are skipped.
 * An empty or invalid window returns [] without a read. Errors are DataErrors (plain English).
 */
export async function listEntriesBetween(
  ctx: DataCtx,
  cid: string,
  from: Date,
  to: Date,
  max: number = RANGE_MAX,
): Promise<Entry[]> {
  const fromMs = from.getTime();
  const toMs = to.getTime();
  if (!Number.isFinite(fromMs) || !Number.isFinite(toMs) || fromMs > toMs) return [];
  try {
    const snap = await getDocs(
      query(
        collection(ctx.db, 'circles', cid, 'entries'),
        where('occurredAt', '>=', Timestamp.fromMillis(fromMs)),
        where('occurredAt', '<=', Timestamp.fromMillis(toMs)),
        orderBy('occurredAt', 'desc'),
        limit(clampMax(max)),
      ),
    );
    const list: Entry[] = [];
    for (const d of snap.docs) {
      const e = toEntry(
        d.id,
        d.data({ serverTimestamps: 'estimate' }),
        d.metadata.hasPendingWrites,
      );
      if (e) list.push(e);
    }
    return list;
  } catch (e) {
    throw toDataError(e, MESSAGES.notMember);
  }
}
