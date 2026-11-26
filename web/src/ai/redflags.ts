/**
 * Red-flag safety net (MASTER_GUIDE 6.7), driven by shared/safety/red-flags.json. No AI.
 * Negation is not interpreted (accepted policy): false alarms are preferred to misses,
 * and logging is never blocked.
 */
import flagsJson from '../../../shared/safety/red-flags.json';
import type { RedFlagResult } from './types';

interface RedFlagsFile {
  phrases: string[];
  stripInvisible: {
    regex: string;
    flags: string;
    replacement: string;
    extraCodePointRanges: string[][];
  };
  foldFullwidth: { range: string[]; offset: number };
  banner: { text: string; button: string; buttonEnabledAfterSeconds: number };
}

const FLAGS: RedFlagsFile = flagsJson;

const INVISIBLE = new RegExp(FLAGS.stripInvisible.regex, FLAGS.stripInvisible.flags);
const INVISIBLE_RANGES: readonly (readonly [number, number])[] =
  FLAGS.stripInvisible.extraCodePointRanges.map(([a, b]) => [
    parseInt(a ?? '', 16),
    parseInt(b ?? '', 16),
  ]);
const FW_FROM = parseInt(FLAGS.foldFullwidth.range[0] ?? '', 16);
const FW_TO = parseInt(FLAGS.foldFullwidth.range[1] ?? '', 16);

/** Steps 0 (strip invisible: regex + code point ranges), 0b (NFC), 0c (fullwidth -> ASCII). */
function prepare(text: string): string {
  let out = '';
  for (const ch of text.replace(INVISIBLE, FLAGS.stripInvisible.replacement).normalize('NFC')) {
    const cp = ch.codePointAt(0) ?? 0;
    if (INVISIBLE_RANGES.some(([a, b]) => cp >= a && cp <= b)) continue;
    out +=
      cp >= FW_FROM && cp <= FW_TO ? String.fromCodePoint(cp + FLAGS.foldFullwidth.offset) : ch;
  }
  return out;
}

/** Normalisation steps 0-5 from red-flags.json. */
export function normalizeForFlags(text: string): string {
  return prepare(text)
    .toLowerCase()
    .replace(/[\u2018\u2019`\u00B4]/gu, "'")
    .replace(/'/g, '')
    .replace(/[^\p{L}\p{N}]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const PHRASES: readonly { phrase: string; needle: string }[] = FLAGS.phrases.map((phrase) => ({
  phrase,
  needle: ` ${normalizeForFlags(phrase)} `,
}));

/** Detects red-flag phrases in raw text (whole words, normalised). */
export function detectRedFlags(text: string): RedFlagResult {
  const hay = ` ${normalizeForFlags(text)} `;
  const matched = PHRASES.filter((p) => hay.includes(p.needle)).map((p) => p.phrase);
  return { redFlag: matched.length > 0, matched };
}

/** redFlag = any phrase matches OR the validated model output has mentionsUrgentSymptom === true. */
export function isRedFlag(text: string, mentionsUrgentSymptom = false): boolean {
  return mentionsUrgentSymptom || detectRedFlags(text).redFlag;
}

export const RED_FLAG_BANNER = FLAGS.banner;
