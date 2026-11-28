import { describe, expect, it } from 'vitest';
import { fallbackHandoff, FALLBACK_LABEL } from '../../../ai/fallbacks';
import { EMPTY_HANDOFF_TEXT } from '../../../ai/router';
import { strings } from '../../../strings';
import { makeEntry, makeMember, XSS } from '../../components/test/fixtures';
import { questionsText, weekRange } from './format';
import { parseHandoffText } from './parse';
import { authorNames, formatNames } from './people';

const others = strings.app.handoff.others;

describe('parseHandoffText (F3 shape)', () => {
  it('three headings with "- " bullets', () => {
    const text =
      'Since last shift:\n- Ate half lunch\n- Nap 2-3pm\nWatch for:\n- Dizzy after tablets\nTo do:\n- Refill metformin by Friday';
    expect(parseHandoffText(text)).toEqual({
      label: null,
      sections: [
        { key: 'since', items: ['Ate half lunch', 'Nap 2-3pm'] },
        { key: 'watch', items: ['Dizzy after tablets'] },
        { key: 'todo', items: ['Refill metformin by Friday'] },
      ],
    });
  });

  it('the 6.8 fallback text (label + "- Nothing noted") parses', () => {
    const fb = fallbackHandoff(
      [
        {
          occurredAt: new Date(Date.UTC(2026, 10, 28, 9, 10)),
          authorName: 'Leo',
          items: [{ kind: 'symptom', text: 'Dizzy', value: '' }],
          followUps: [],
          redFlag: false,
        },
      ],
      { timeZone: 'UTC' },
    );
    const parsed = parseHandoffText(`${FALLBACK_LABEL}\n${fb.text}`);
    expect(parsed?.label).toBe(FALLBACK_LABEL);
    expect(parsed?.sections.map((s) => s.items.length)).toEqual([1, 1, 0]);
  });

  it('tolerates markdown markers, inline content after the colon, * and • bullets, CRLF', () => {
    const text =
      '**Since last shift:** ate well\r\n* walked\r\n## Watch for\r\n• cough\r\nTo do: call GP';
    expect(parseHandoffText(text)?.sections).toEqual([
      { key: 'since', items: ['ate well', 'walked'] },
      { key: 'watch', items: ['cough'] },
      { key: 'todo', items: ['call GP'] },
    ]);
  });

  it('keeps hostile text as a plain string item', () => {
    const parsed = parseHandoffText(`Since last shift:\n- ${XSS}\nWatch for:\nTo do:`);
    expect(parsed?.sections[0]?.items).toEqual([XSS]);
  });

  it.each([
    ['empty-window text', EMPTY_HANDOFF_TEXT],
    ['text before the first heading', 'Hello\nSince last shift:\n- a\nWatch for:\nTo do:'],
    ['missing heading', 'Since last shift:\n- a\nTo do:\n- b'],
    ['wrong order', 'Watch for:\nSince last shift:\nTo do:'],
    ['duplicate heading', 'Since last shift:\nWatch for:\nWatch for:\nTo do:'],
    ['sentence that starts like a heading', 'Watch for dizziness\nSince last shift:\nTo do:'],
  ])('%s -> null (shown as plain text)', (_name, text) => {
    expect(parseHandoffText(text)).toBeNull();
  });
});

describe('authorNames / formatNames (count line)', () => {
  const maya = makeMember({ uid: 'uid-maya', displayName: 'Maya', role: 'owner' });
  const leo = makeMember();

  it('one name per author uid, newest first, from the member doc', () => {
    const entries = [
      makeEntry({ id: 'a', authorUid: 'uid-maya', authorName: 'spoof' }),
      makeEntry({ id: 'b' }),
      makeEntry({ id: 'c', authorUid: 'uid-maya' }),
    ];
    expect(authorNames(entries, [maya, leo]).map((a) => a.name)).toEqual(['Maya', 'Leo']);
  });

  it('former member keeps the stored name with a suffix; colliding names get the join date', () => {
    const alice1 = makeMember({
      uid: 'u1',
      displayName: 'Alice',
      joinedAt: new Date(2026, 10, 20),
    });
    const alice2 = makeMember({
      uid: 'u2',
      displayName: 'ALICE',
      joinedAt: new Date(2026, 10, 26),
    });
    const entries = [
      makeEntry({ authorUid: 'u1' }),
      makeEntry({ authorUid: 'u2' }),
      makeEntry({ authorUid: 'gone', authorName: 'Sam' }),
    ];
    expect(authorNames(entries, [alice1, alice2]).map((a) => a.name)).toEqual([
      'Alice (joined 20 Nov)',
      'ALICE (joined 26 Nov)',
      'Sam (former member)',
    ]);
  });

  it.each([
    [['Maya'], 'Maya'],
    [['Maya', 'Leo'], 'Maya and Leo'],
    [['Maya', 'Leo', 'Sam'], 'Maya, Leo and Sam'],
    [['Maya', 'Leo', 'Sam', 'Ana'], 'Maya, Leo and 2 others'],
    [['Maya', 'Leo', 'Sam', 'Ana', 'Bo'], 'Maya, Leo and 3 others'],
  ])('%j -> %s', (names, out) => {
    expect(formatNames(names, others)).toBe(out);
  });

  it('count strings', () => {
    const s = strings.app.handoff;
    expect(s.count(12, 'Maya and Leo')).toBe('12 notes from Maya and Leo');
    expect(s.count(1, 'Leo')).toBe('1 note from Leo');
    expect(s.count(0, '')).toBe('No notes in this window.');
    expect(s.empty).toBe(EMPTY_HANDOFF_TEXT);
  });
});

describe('format helpers', () => {
  it('questionsText numbers the questions only', () => {
    expect(questionsText(['Is the dose right?', 'Why dizzy?'])).toBe(
      '1. Is the dose right?\n2. Why dizzy?',
    );
  });

  it('weekRange spans 7 days', () => {
    expect(weekRange(new Date(2026, 10, 21, 18, 0))).toEqual(['21 Nov', '28 Nov']);
  });
});
