/** Date labels for the handoff and digest screens. Pure. */
import { DEFAULT_LOCALE, dayLabel, formatShortDate, formatTime } from '../../components/dates';

const DAY_MS = 24 * 60 * 60 * 1000;

/** "Today 09:10", "Yesterday 18:00", "Mon 23 Nov 07:45". */
export function formatWhen(d: Date, now: Date, locale = DEFAULT_LOCALE): string {
  return `${dayLabel(d, now, locale)} ${formatTime(d, locale)}`;
}

/** "21 Nov" .. "28 Nov" for a digest week starting at weekStart. */
export function weekRange(weekStart: Date, locale = DEFAULT_LOCALE): [string, string] {
  return [
    formatShortDate(weekStart, locale),
    formatShortDate(new Date(weekStart.getTime() + 7 * DAY_MS), locale),
  ];
}

/** Questions as numbered lines ("1. ...") for "Copy questions" (F9: copies only the questions). */
export function questionsText(questions: readonly string[]): string {
  return questions.map((q, i) => `${i + 1}. ${q}`).join('\n');
}
