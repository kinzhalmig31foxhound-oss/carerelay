// Client-side shaping of every write so the frozen rules accept it (contract 0, 7, 8).
// Pure functions, no Firebase. All strings go through clip() from the shared validator, which
// trims, clips by UTF-16 length and never splits a surrogate pair.
import { clip, DIGEST_ITEM_MAX, DIGEST_SUMMARY_MAX, TEXT_MAX } from '../ai/validate';
import { KINDS, type CareItem, type Kind } from '../ai/types';
import { DataError, MESSAGES } from './errors';

export const LIMITS = {
  displayName: 40,
  circleName: 60,
  recipientAlias: 30,
  itemText: TEXT_MAX,
  itemValue: TEXT_MAX,
  followUp: TEXT_MAX,
  items: 8,
  followUps: 4,
  modelVersion: 80,
  rawNote: 1200,
  handoffText: 1500,
  digestSummary: DIGEST_SUMMARY_MAX,
  digestItem: DIGEST_ITEM_MAX,
  patterns: 5,
  doctorQuestions: 8,
  maxCircles: 5,
} as const;

export const MINUTE_MS = 60_000;
export const DAY_MS = 24 * 60 * MINUTE_MS;
/** Rules window for occurredAt: now - 8 days ... now + 5 min (request.time). */
export const OCCURRED_MAX_AGE_MS = 8 * DAY_MS;
export const OCCURRED_MAX_AHEAD_MS = 5 * MINUTE_MS;
/** Safety margin inside the rules window for clock skew and send delay. */
export const OCCURRED_MARGIN_MS = 10 * MINUTE_MS;

function isKind(k: unknown): k is Kind {
  return typeof k === 'string' && (KINDS as readonly string[]).includes(k);
}

/** Required text: clipped; throws 'invalid' with `emptyMessage` when nothing is left. */
export function requiredText(s: unknown, max: number, emptyMessage: string = MESSAGES.nameRequired): string {
  const t = typeof s === 'string' ? clip(s, max) : '';
  if (t === '') throw new DataError('invalid', emptyMessage);
  return t;
}

/** Optional text (may be ""): clipped. */
export function optionalText(s: unknown, max: number): string {
  return typeof s === 'string' ? clip(s, max) : '';
}

/** List of non-empty clipped strings, at most `maxItems`. */
export function cleanStrings(list: unknown, maxLen: number, maxItems: number): string[] {
  if (!Array.isArray(list)) return [];
  const out: string[] = [];
  for (const s of list) {
    if (out.length >= maxItems) break;
    if (typeof s !== 'string') continue;
    const t = clip(s, maxLen);
    if (t !== '') out.push(t);
  }
  return out;
}

/** Items with exactly {kind, text, value}; text 1-120, value 0-120; unknown kind -> 'note'; max 8. */
export function cleanItems(list: unknown): CareItem[] {
  if (!Array.isArray(list)) return [];
  const out: CareItem[] = [];
  for (const raw of list) {
    if (out.length >= LIMITS.items) break;
    if (typeof raw !== 'object' || raw === null) continue;
    const it = raw as Record<string, unknown>;
    const text = optionalText(it.text, LIMITS.itemText);
    if (text === '') continue;
    out.push({
      kind: isKind(it.kind) ? it.kind : 'note',
      text,
      value: optionalText(it.value, LIMITS.itemValue),
    });
  }
  return out;
}

/** Throws 'invalid' when `occurredAt` is outside the rules window (with a safety margin). */
export function checkOccurredAt(occurredAt: Date, now: number = Date.now()): void {
  const t = occurredAt.getTime();
  if (!Number.isFinite(t)) throw new DataError('invalid', MESSAGES.tooOld);
  if (t < now - OCCURRED_MAX_AGE_MS + OCCURRED_MARGIN_MS) throw new DataError('invalid', MESSAGES.tooOld);
  if (t > now + OCCURRED_MAX_AHEAD_MS - MINUTE_MS) throw new DataError('invalid', MESSAGES.inFuture);
}
