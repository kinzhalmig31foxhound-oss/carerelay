/**
 * Plain note without AI (6.8): keep the whole note. A note item may hold at most TEXT_MAX (120)
 * characters and an entry at most MAX_ITEMS (8) items (Firestore rules itemOk/itemsOk), so the
 * note is split into sentence-sized pieces of up to 120 characters. `complete` is false when the
 * note is longer than 8 pieces can hold; the caller then also stores the full text as rawNote
 * (rules allow up to 1200 characters), so nothing the user typed is lost.
 */
import type { CareItem } from '../ai/types';
import { MAX_ITEMS, TEXT_MAX } from '../ai/validate';

export interface PlainNote {
  items: CareItem[];
  complete: boolean;
}

/** Splits a piece longer than `max` at word boundaries (a single over-long word is cut). */
function hardSplit(text: string, max: number): string[] {
  const out: string[] = [];
  let rest = text;
  while (rest.length > max) {
    const cut = rest.lastIndexOf(' ', max);
    const at = cut > 0 ? cut : max;
    out.push(rest.slice(0, at).trim());
    rest = rest.slice(at).trim();
  }
  if (rest !== '') out.push(rest);
  return out;
}

export function plainNoteItems(note: string, max = TEXT_MAX, maxItems = MAX_ITEMS): PlainNote {
  const text = note.trim();
  if (text === '') return { items: [], complete: true };
  // Sentences and lines first, so each piece reads naturally.
  const sentences = text
    .split(/(?<=[.!?;])\s+|\n+/)
    .map((s) => s.replace(/\s+/g, ' ').trim())
    .filter((s) => s !== '');
  const pieces: string[] = [];
  let current = '';
  for (const sentence of sentences) {
    for (const part of sentence.length > max ? hardSplit(sentence, max) : [sentence]) {
      if (current === '') current = part;
      else if (current.length + 1 + part.length <= max) current = `${current} ${part}`;
      else {
        pieces.push(current);
        current = part;
      }
    }
  }
  if (current !== '') pieces.push(current);
  const kept = pieces.slice(0, maxItems);
  return {
    items: kept.map((t) => ({ kind: 'note', text: t, value: '' })),
    complete: kept.length === pieces.length,
  };
}
