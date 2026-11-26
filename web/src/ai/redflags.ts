/**
 * Red-flag safety net (MASTER_GUIDE 6.7), driven by shared/safety/red-flags.json. No AI.
 * Negation is not interpreted (accepted policy): false alarms are preferred to misses,
 * and logging is never blocked.
 */
import flagsJson from '../../../shared/safety/red-flags.json';
import type { RedFlagResult } from './types';

interface RedFlagsFile {
  phrases: string[];
  stripInvisible: { regex: string; flags: string; replacement: string };
  banner: { text: string; button: string; buttonEnabledAfterSeconds: number };
}

const FLAGS: RedFlagsFile = flagsJson;

const INVISIBLE = new RegExp(FLAGS.stripInvisible.regex, FLAGS.stripInvisible.flags);

/** Normalisation steps 0-5 from red-flags.json. */
export function normalizeForFlags(text: string): string {
  return text
    .replace(INVISIBLE, FLAGS.stripInvisible.replacement)
    .toLowerCase()
    .replace(/[‘’`´]/gu, "'")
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
