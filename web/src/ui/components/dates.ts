/** Pure date helpers for entry cards, day groups and the composer "When?" picker. */
import { strings } from '../../strings';

export const DEFAULT_LOCALE = 'en-GB';
export const MAX_DAYS_BACK = 7;
const DAY_MS = 24 * 60 * 60 * 1000;

function dayKey(d: Date): string {
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

/** "09:10" (24 h, local time). */
export function formatTime(d: Date, locale = DEFAULT_LOCALE): string {
  return new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' }).format(d);
}

/** "26 Nov" (used for the "(joined 26 Nov)" suffix). */
export function formatShortDate(d: Date, locale = DEFAULT_LOCALE): string {
  return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' }).format(d);
}

/** "Today" / "Yesterday" / "Mon 23 Nov" (year added when it is not the current year). */
export function dayLabel(d: Date, now: Date, locale = DEFAULT_LOCALE): string {
  if (dayKey(d) === dayKey(now)) return strings.components.day.today;
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  if (dayKey(d) === dayKey(yesterday)) return strings.components.day.yesterday;
  const parts = new Intl.DateTimeFormat(locale, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    ...(d.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }),
  }).formatToParts(d);
  return parts
    .filter((p) => p.type !== 'literal')
    .map((p) => p.value)
    .join(' ');
}

export interface DayGroup<T> {
  /** Stable local-day key, e.g. "2026-11-23". */
  key: string;
  label: string;
  entries: T[];
}

/**
 * Groups entries by the local day of occurredAt, keeping the input order (timeline is newest
 * first). Labels: "Today", "Yesterday", "Mon 23 Nov".
 */
export function groupByDay<T extends { occurredAt: Date }>(
  entries: readonly T[],
  now: Date,
  locale = DEFAULT_LOCALE,
): DayGroup<T>[] {
  const groups: DayGroup<T>[] = [];
  const byKey = new Map<string, DayGroup<T>>();
  for (const entry of entries) {
    const key = dayKey(entry.occurredAt);
    let group = byKey.get(key);
    if (!group) {
      group = { key, label: dayLabel(entry.occurredAt, now, locale), entries: [] };
      byKey.set(key, group);
      groups.push(group);
    }
    group.entries.push(entry);
  }
  return groups;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Date -> value for <input type="datetime-local"> ("YYYY-MM-DDTHH:mm", local time). */
export function toLocalInputValue(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Parses a datetime-local value as local time. Returns null when invalid. */
export function parseLocalInputValue(value: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value);
  if (!m) return null;
  const [y, mo, d, h, mi] = m.slice(1).map(Number) as [number, number, number, number, number];
  const date = new Date(y, mo - 1, d, h, mi);
  if (Number.isNaN(date.getTime()) || date.getMonth() !== mo - 1 || date.getDate() !== d) {
    return null;
  }
  return date;
}

/** F1: "When?" may be up to 7 days back and never in the future (minute precision). */
export function whenBounds(now: Date): { min: Date; max: Date } {
  const max = new Date(now);
  max.setSeconds(59, 999);
  const min = new Date(now.getTime() - MAX_DAYS_BACK * DAY_MS);
  min.setSeconds(0, 0);
  return { min, max };
}

export function isWithinWhenBounds(d: Date, now: Date): boolean {
  const { min, max } = whenBounds(now);
  return d.getTime() >= min.getTime() && d.getTime() <= max.getTime();
}
