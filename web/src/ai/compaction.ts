/**
 * Compaction of care-log entries into prompt lines (MASTER_GUIDE 6.5; rules in
 * shared/test-vectors/compaction.json). Deterministic and pure. Runs on local names;
 * on the cloud path the Redaction Shield is applied afterwards to each line separately with
 * redactAll(result.lines, ctx) (one shared mapping), never to the joined text: redact() has a
 * per-call input cap (shared/redaction/rules.json limits) and fails closed (blocked) above it.
 */
import type { CompactEntry, CompactOptions, CompactResult } from './types';

/** 6.5 budgets (estimated tokens). */
export const ON_DEVICE_BUDGET_TOKENS = 3000;
export const CLOUD_DIGEST_BUDGET_TOKENS = 20000;
/** F9 on-device fallback window. */
export const ON_DEVICE_DIGEST_HOURS = 48;

/** estimate tokens = ceil(chars / 4). */
export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}

export function toMillis(t: string | number | Date): number {
  const ms = t instanceof Date ? t.getTime() : typeof t === 'number' ? t : Date.parse(t);
  if (Number.isNaN(ms)) throw new Error(`invalid time: ${String(t)}`);
  return ms;
}

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatterFor(timeZone: string): Intl.DateTimeFormat {
  let f = formatters.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone,
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    });
    formatters.set(timeZone, f);
  }
  return f;
}

/** "{ddd HH:mm}" in the given IANA time zone, e.g. "Mon 09:10". */
export function formatStamp(ms: number, timeZone: string): string {
  const parts = formatterFor(timeZone).formatToParts(new Date(ms));
  const get = (type: Intl.DateTimeFormatPartTypes): string =>
    parts.find((p) => p.type === type)?.value ?? '';
  return `${get('weekday')} ${get('hour')}:${get('minute')}`;
}

export function collapse(s: string): string {
  return s.replace(/\s+/g, ' ').trim();
}

/** Sorts oldest first (stable) and applies the optional sinceHours window. */
export function selectEntries<E extends CompactEntry>(
  entries: readonly E[],
  options: Pick<CompactOptions, 'now' | 'sinceHours'>,
): { entry: E; ms: number }[] {
  let list = entries.map((entry) => ({ entry, ms: toMillis(entry.occurredAt) }));
  if (options.sinceHours !== undefined) {
    const from = toMillis(options.now ?? Date.now()) - options.sinceHours * 3_600_000;
    list = list.filter((e) => e.ms >= from);
  }
  return list.sort((a, b) => a.ms - b.ms); // Array.prototype.sort is stable
}

/** Lines for one entry: items, then TODO lines, then the URGENT-FLAG line. */
export function entryLines(entry: CompactEntry, stamp: string): string[] {
  const lines: string[] = [];
  const author = collapse(entry.authorName);
  for (const item of entry.items) {
    const value = collapse(item.value);
    let line = `${stamp} ${item.kind.toUpperCase()}: ${collapse(item.text)}`;
    if (value !== '') line += ` (${value})`;
    if (author !== '') line += ` [by ${author}]`;
    lines.push(line);
  }
  for (const f of entry.followUps) lines.push(`${stamp} TODO: ${collapse(f)}`);
  if (entry.redFlag) {
    const symptoms = entry.items.filter((i) => i.kind === 'symptom');
    const source = symptoms.length > 0 ? symptoms : entry.items;
    lines.push(`${stamp} URGENT-FLAG: ${source.map((i) => collapse(i.text)).join('; ')}`);
  }
  return lines;
}

/** compact(entries, options) -> { lines, text, estimatedTokens, droppedLines } (6.5). */
export function compact(entries: readonly CompactEntry[], options: CompactOptions): CompactResult {
  const lines: string[] = [];
  for (const { entry, ms } of selectEntries(entries, options)) {
    lines.push(...entryLines(entry, formatStamp(ms, options.timeZone)));
  }
  let text = lines.join('\n');
  let droppedLines = 0;
  if (options.budgetTokens !== undefined) {
    while (lines.length > 0 && estimateTokens(text) > options.budgetTokens) {
      lines.shift(); // keep newest lines
      droppedLines++;
      text = lines.join('\n');
    }
  }
  return { lines, text, estimatedTokens: estimateTokens(text), droppedLines };
}
