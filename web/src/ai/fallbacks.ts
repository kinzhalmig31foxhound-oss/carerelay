/**
 * Deterministic fallbacks when no AI is available (MASTER_GUIDE 6.8). Pure, no network.
 * F3 and F9 results carry the label "Made without AI"; F1 results are saved with source "none".
 */
import { collapse, entryLines, formatStamp, selectEntries } from './compaction';
import { clip, MAX_FOLLOW_UPS } from './validate';
import { KINDS } from './types';
import type { CareEntryOutput, CompactEntry, CompactOptions, Kind } from './types';

export const FALLBACK_LABEL = 'Made without AI';

/** 6.8 F1 follow-up regex with the leading \b (shared VERSION 2 decision). */
export const FOLLOW_UP_REGEX = /\b(need to|remember to|todo|to do|refill|call|book)\b[^.]*/gi;

/** F1: one plain note item (first 120 chars) + regex follow-ups (max 4). */
export function fallbackStructure(note: string): CareEntryOutput {
  const followUps: string[] = [];
  for (const m of note.matchAll(FOLLOW_UP_REGEX)) {
    if (followUps.length >= MAX_FOLLOW_UPS) break;
    const s = clip(m[0]);
    if (s !== '') followUps.push(s);
  }
  return {
    items: [{ kind: 'note', text: clip(note), value: '' }],
    followUps,
    mentionsUrgentSymptom: false,
  };
}

export const HANDOFF_HEADINGS = ['Since last shift:', 'Watch for:', 'To do:'] as const;
export const NOTHING_NOTED = '- Nothing noted';
/** "Since last shift" shows the last 4 item lines (6.8). */
export const HANDOFF_RECENT_ITEMS = 4;

export interface FallbackHandoff {
  label: typeof FALLBACK_LABEL;
  sinceLastShift: string[];
  watchFor: string[];
  toDo: string[];
  /** Plain text in the handoff_v1 layout (headings + "- " bullets). */
  text: string;
}

const LINE_TAG = /^\S+ \d\d:\d\d ([A-Z-]+): /;

function section(heading: string, lines: readonly string[]): string {
  const bullets = lines.length > 0 ? lines.map((l) => `- ${l}`) : [NOTHING_NOTED];
  return [heading, ...bullets].join('\n');
}

/**
 * F3: handoff from compacted lines. "Since last shift" = last 4 item lines;
 * "Watch for" = SYMPTOM and URGENT-FLAG lines; "To do" = TODO lines. Oldest first.
 */
export function fallbackHandoff(
  entries: readonly CompactEntry[],
  options: CompactOptions,
): FallbackHandoff {
  const items: string[] = [];
  const watchFor: string[] = [];
  const toDo: string[] = [];
  for (const { entry, ms } of selectEntries(entries, options)) {
    for (const line of entryLines(entry, formatStamp(ms, options.timeZone))) {
      const tag = LINE_TAG.exec(line)?.[1];
      if (tag === 'TODO') toDo.push(line);
      else if (tag === 'URGENT-FLAG') watchFor.push(line);
      else {
        items.push(line);
        if (tag === 'SYMPTOM') watchFor.push(line);
      }
    }
  }
  const sinceLastShift = items.slice(-HANDOFF_RECENT_ITEMS);
  const [h1, h2, h3] = HANDOFF_HEADINGS;
  const text = [section(h1, sinceLastShift), section(h2, watchFor), section(h3, toDo)].join('\n');
  return { label: FALLBACK_LABEL, sinceLastShift, watchFor, toDo, text };
}

export interface DigestDay {
  /** Local calendar date YYYY-MM-DD in options.timeZone. */
  date: string;
  /** English 3-letter weekday. */
  weekday: string;
  /** Items per kind (only kinds with a count > 0, in schema enum order). */
  counts: Partial<Record<Kind, number>>;
}

export interface FallbackDigest {
  label: typeof FALLBACK_LABEL;
  days: DigestDay[];
  /** Follow-ups oldest first, as "{ddd HH:mm} {followUp}". */
  followUps: string[];
  text: string;
}

const dayFormatters = new Map<string, Intl.DateTimeFormat>();

function localDay(ms: number, timeZone: string): { date: string; weekday: string } {
  let f = dayFormatters.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone,
      weekday: 'short',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    dayFormatters.set(timeZone, f);
  }
  const parts = f.formatToParts(new Date(ms));
  const get = (type: Intl.DateTimeFormatPartTypes): string =>
    parts.find((p) => p.type === type)?.value ?? '';
  return { date: `${get('year')}-${get('month')}-${get('day')}`, weekday: get('weekday') };
}

/** F9: counts per kind per day + list of follow-ups (6.8). */
export function fallbackDigest(
  entries: readonly CompactEntry[],
  options: CompactOptions,
): FallbackDigest {
  const days: DigestDay[] = [];
  const followUps: string[] = [];
  for (const { entry, ms } of selectEntries(entries, options)) {
    const { date, weekday } = localDay(ms, options.timeZone);
    let day = days.find((d) => d.date === date);
    if (!day) {
      day = { date, weekday, counts: {} };
      days.push(day);
    }
    for (const item of entry.items) day.counts[item.kind] = (day.counts[item.kind] ?? 0) + 1;
    const stamp = formatStamp(ms, options.timeZone);
    for (const f of entry.followUps) {
      const s = collapse(f);
      if (s !== '') followUps.push(`${stamp} ${s}`);
    }
  }
  for (const d of days) {
    const ordered: Partial<Record<Kind, number>> = {};
    for (const k of KINDS) if (d.counts[k]) ordered[k] = d.counts[k];
    d.counts = ordered;
  }
  const dayLines = days.map((d) => {
    const counts = KINDS.filter((k) => d.counts[k]).map((k) => `${k} ${String(d.counts[k])}`);
    return `- ${d.weekday} ${d.date}: ${counts.length > 0 ? counts.join(', ') : 'nothing logged'}`;
  });
  const text = [
    'Entries per day:',
    ...(dayLines.length > 0 ? dayLines : [NOTHING_NOTED]),
    'Follow-ups:',
    ...(followUps.length > 0 ? followUps.map((f) => `- ${f}`) : [NOTHING_NOTED]),
  ].join('\n');
  return { label: FALLBACK_LABEL, days, followUps, text };
}
