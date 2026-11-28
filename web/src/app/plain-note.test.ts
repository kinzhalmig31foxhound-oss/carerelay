import { describe, expect, it } from 'vitest';
import { plainNoteItems } from './plain-note';

const words = (s: string) => s.replace(/\s+/g, ' ').trim();

describe('plainNoteItems (plain note without AI keeps the whole note)', () => {
  it('a short note is one item, unchanged', () => {
    expect(plainNoteItems('Gave 2 BP tablets at 9.')).toEqual({
      items: [{ kind: 'note', text: 'Gave 2 BP tablets at 9.', value: '' }],
      complete: true,
    });
  });

  it('a long note is split into pieces of at most 120 characters, nothing dropped', () => {
    const note =
      'Grandpa Joe slept badly and woke up twice in the night asking for water. ' +
      'He took his morning tablets at 9 with half a slice of toast and some tea. ' +
      'Around noon he said his left knee hurt when walking to the kitchen, so we rested. ' +
      'Evening was calm; he watched cricket and ate most of his dinner.';
    const res = plainNoteItems(note);
    expect(res.complete).toBe(true);
    expect(res.items.length).toBeGreaterThan(1);
    for (const item of res.items) {
      expect(item.kind).toBe('note');
      expect(item.text.length).toBeGreaterThan(0);
      expect(item.text.length).toBeLessThanOrEqual(120);
    }
    expect(res.items.map((i) => i.text).join(' ')).toBe(words(note));
  });

  it('one very long sentence without punctuation is split at word boundaries', () => {
    const note = Array.from({ length: 60 }, (_, i) => `word${String(i)}`).join(' ');
    const res = plainNoteItems(note);
    expect(res.items.every((i) => i.text.length <= 120)).toBe(true);
    expect(res.items.map((i) => i.text).join(' ')).toBe(note);
  });

  it('a word longer than 120 characters is cut, not lost', () => {
    const long = 'x'.repeat(250);
    const res = plainNoteItems(long);
    expect(res.items.map((i) => i.text).join('')).toBe(long);
    expect(res.items.every((i) => i.text.length <= 120)).toBe(true);
  });

  it('more than 8 pieces: keeps 8 and reports incomplete (caller stores rawNote)', () => {
    const note = Array.from(
      { length: 20 },
      (_, i) => `Sentence number ${String(i)} ${'a'.repeat(90)}.`,
    ).join(' ');
    const res = plainNoteItems(note);
    expect(res.items).toHaveLength(8);
    expect(res.complete).toBe(false);
  });

  it('newlines count as sentence breaks (short lines still share a piece); empty input gives no items', () => {
    expect(plainNoteItems('Lunch: soup\nWalk: 10 min').items.map((i) => i.text)).toEqual([
      'Lunch: soup Walk: 10 min',
    ]);
    expect(plainNoteItems('   ')).toEqual({ items: [], complete: true });
  });
});
