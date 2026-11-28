/** Small time helpers for the Log and Timeline screens (local time). */
import { useEffect, useState } from 'react';
import { strings } from '../../../strings';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const ago = strings.app.log.ago;

function startOfDay(d: Date): number {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

export function isSameLocalDay(a: Date, b: Date): boolean {
  return startOfDay(a) === startOfDay(b);
}

/** "just now" / "5 min ago" / "2h ago" / "yesterday" / "3 days ago" (10.2 last-handoff link). */
export function timeAgo(then: Date, now: Date): string {
  const diff = Math.max(0, now.getTime() - then.getTime());
  if (diff < MINUTE) return ago.justNow;
  if (diff < HOUR) return ago.minutes(Math.floor(diff / MINUTE));
  if (diff < DAY) return ago.hours(Math.floor(diff / HOUR));
  const days = Math.max(1, Math.round((startOfDay(now) - startOfDay(then)) / DAY));
  return days === 1 ? ago.yesterday : ago.days(days);
}

/** Current time, refreshed every `intervalMs` (relative times and the "Today" group stay right). */
export function useNow(intervalMs = MINUTE): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => {
      setNow(new Date());
    }, intervalMs);
    return () => {
      clearInterval(timer);
    };
  }, [intervalMs]);
  return now;
}
