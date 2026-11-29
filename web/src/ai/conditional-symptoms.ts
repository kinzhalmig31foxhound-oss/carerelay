/**
 * User test 29 Nov, M3: for "Call the clinic if he feels dizzy" the model wrote the item
 * "Symptom: Dizzy feeling", which never happened, and the handoff and digest repeated it.
 *
 * Deterministic guard on every structured note (on device and cloud): a symptom item whose words
 * appear in the raw note only inside a conditional part ("if he feels dizzy", "in case of
 * vomiting", "watch for swelling") is not a symptom. If a follow-up already covers it, the item is
 * dropped; otherwise it becomes a plain note "Watch for: ...". Symptoms that are also written as
 * facts ("He was dizzy. Call if he feels dizzy again") are kept.
 */
import type { CareItem } from './types';

/** Conditional parts run from the trigger to the end of the sentence or clause. */
const CONDITIONAL =
  /(?<![\p{L}\p{N}])(?:if|in case(?: of)?|incase|should (?:he|she|they)|watch (?:out )?for|look out for|agar)(?![\p{L}\p{N}])[^.!?;\n]*/giu;

const STOP = new Set([
  'feeling', 'feel', 'feels', 'felt', 'some', 'bit', 'little', 'slight', 'slightly', 'mild',
  'very', 'after', 'before', 'with', 'the', 'and', 'of', 'in', 'on', 'at', 'he', 'she', 'they',
  'his', 'her', 'was', 'is', 'had', 'has', 'got', 'gets', 'get', 'possible', 'if', 'for', 'any',
  'more', 'less', 'sudden', 'again', 'when', 'watch', 'call', 'clinic', 'doctor',
]);

/** Very small stemmer: "dizzy" / "dizziness" -> "dizz", "vomiting" -> "vomit", "swollen" stays. */
export function stem(word: string): string {
  const w = word.toLowerCase();
  const s = w.replace(/(?:iness|ness|ing|ed|ous|ies|es|ly|s|y)$/u, '');
  return s.length >= 3 ? s : w;
}

function stems(text: string): string[] {
  const out: string[] = [];
  for (const m of text.toLowerCase().matchAll(/\p{L}+/gu)) {
    const w = m[0];
    if (w.length < 3 || STOP.has(w)) continue;
    out.push(stem(w));
  }
  return out;
}

/** Splits the raw note into its conditional parts and the rest (facts). */
export function splitConditional(note: string): { conditional: string; facts: string } {
  const conditional: string[] = [];
  const facts = note.replace(CONDITIONAL, (part) => {
    conditional.push(part);
    return ' ';
  });
  return { conditional: conditional.join(' '), facts };
}

export function guardConditionalSymptoms(
  items: readonly CareItem[],
  followUps: readonly string[],
  originalNote: string,
): CareItem[] {
  const { conditional, facts } = splitConditional(originalNote);
  if (conditional.trim() === '') return [...items];
  const condStems = new Set(stems(conditional));
  const factStems = new Set(stems(facts));
  const followStems = new Set(stems(followUps.join(' ')));
  const out: CareItem[] = [];
  for (const item of items) {
    if (item.kind !== 'symptom') {
      out.push(item);
      continue;
    }
    const own = stems(item.text);
    const onlyConditional =
      own.length > 0 && own.some((s) => condStems.has(s)) && !own.some((s) => factStems.has(s));
    if (!onlyConditional) {
      out.push(item);
      continue;
    }
    if (own.some((s) => followStems.has(s))) continue; // the follow-up already says it
    out.push({ kind: 'note', text: `Watch for: ${item.text}`.slice(0, 120).trimEnd(), value: '' });
  }
  return out;
}
