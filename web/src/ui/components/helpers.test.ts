import { describe, expect, it } from 'vitest';
import rules from '../../../../shared/redaction/rules.json';
import {
  AVATAR_PALETTE,
  avatarColorIndex,
  avatarInitial,
  findNameCollisions,
  hashString,
  normalizeName,
} from './attribution';
import {
  dayLabel,
  groupByDay,
  isWithinWhenBounds,
  parseLocalInputValue,
  toLocalInputValue,
  whenBounds,
} from './dates';
import { ENTRY_FILTERS, matchesFilter } from './filters';
import { splitRedactionTokens, TOKEN_SOURCE } from './redaction-tokens';

const NOW = new Date(2026, 10, 28, 12, 0); // Sat 28 Nov 2026, 12:00 local

describe('groupByDay / dayLabel (10.4)', () => {
  it('labels Today, Yesterday and "Mon 23 Nov"', () => {
    expect(dayLabel(new Date(2026, 10, 28, 0, 1), NOW)).toBe('Today');
    expect(dayLabel(new Date(2026, 10, 27, 23, 59), NOW)).toBe('Yesterday');
    expect(dayLabel(new Date(2026, 10, 23, 9, 0), NOW)).toBe('Mon 23 Nov');
  });

  it('adds the year for a different year and handles month/year boundaries', () => {
    expect(dayLabel(new Date(2025, 11, 31, 9, 0), NOW)).toBe('Wed 31 Dec 2025');
    const jan1 = new Date(2027, 0, 1, 8, 0);
    expect(dayLabel(new Date(2026, 11, 31, 22, 0), jan1)).toBe('Yesterday');
  });

  it('groups by local day keeping input order (newest first)', () => {
    const entries = [
      { id: 'a', occurredAt: new Date(2026, 10, 28, 11, 0) },
      { id: 'b', occurredAt: new Date(2026, 10, 28, 7, 30) },
      { id: 'c', occurredAt: new Date(2026, 10, 27, 21, 0) },
      { id: 'd', occurredAt: new Date(2026, 10, 23, 9, 10) },
      { id: 'e', occurredAt: new Date(2026, 10, 23, 8, 0) },
    ];
    const groups = groupByDay(entries, NOW);
    expect(groups.map((g) => g.label)).toEqual(['Today', 'Yesterday', 'Mon 23 Nov']);
    expect(groups.map((g) => g.entries.map((e) => e.id))).toEqual([['a', 'b'], ['c'], ['d', 'e']]);
    expect(new Set(groups.map((g) => g.key)).size).toBe(3);
  });

  it('returns no groups for no entries', () => {
    expect(groupByDay([], NOW)).toEqual([]);
  });
});

describe('"When?" bounds (F1: up to 7 days back, no future)', () => {
  it('accepts now and exactly 7 days back, rejects older and future', () => {
    expect(isWithinWhenBounds(NOW, NOW)).toBe(true);
    expect(isWithinWhenBounds(new Date(2026, 10, 21, 12, 0), NOW)).toBe(true);
    expect(isWithinWhenBounds(new Date(2026, 10, 21, 11, 59), NOW)).toBe(false);
    expect(isWithinWhenBounds(new Date(2026, 10, 28, 12, 1), NOW)).toBe(false);
  });

  it('round-trips datetime-local values and rejects invalid ones', () => {
    const d = new Date(2026, 10, 27, 8, 5);
    expect(toLocalInputValue(d)).toBe('2026-11-27T08:05');
    expect(parseLocalInputValue('2026-11-27T08:05')?.getTime()).toBe(d.getTime());
    expect(parseLocalInputValue('')).toBeNull();
    expect(parseLocalInputValue('2026-02-31T08:00')).toBeNull();
    expect(parseLocalInputValue('not a date')).toBeNull();
    const { min, max } = whenBounds(NOW);
    expect(toLocalInputValue(min)).toBe('2026-11-21T12:00');
    expect(toLocalInputValue(max)).toBe('2026-11-28T12:00');
  });
});

describe('author attribution (contract 7a)', () => {
  it('avatar colour comes from a stable uid hash', () => {
    expect(hashString('')).toBe(0x811c9dc5);
    expect(avatarColorIndex('uid-a')).toBe(avatarColorIndex('uid-a'));
    const indexes = new Set(['u1', 'u2', 'u3', 'u4', 'u5', 'u6', 'u7', 'u8'].map(avatarColorIndex));
    expect(indexes.size).toBeGreaterThan(1);
    for (const i of indexes) expect(i).toBeLessThan(AVATAR_PALETTE.length);
  });

  it('initial is the first letter or digit, skipping invisible characters', () => {
    expect(avatarInitial('alice')).toBe('A');
    expect(avatarInitial('​bob')).toBe('B');
    expect(avatarInitial('  نانی')).toBe('ن');
    expect(avatarInitial('***')).toBe('?');
  });

  it('normalises case, width, spaces and invisible characters', () => {
    expect(normalizeName(' Alice ')).toBe('alice');
    expect(normalizeName('AL​ICE')).toBe('alice');
    expect(normalizeName('Ａｌｉｃｅ')).toBe('alice');
    expect(normalizeName('Al ice')).toBe('alice');
  });

  it('finds colliding members (both get the joined-date suffix)', () => {
    const members = [
      { uid: 'owner', displayName: 'Alice' },
      { uid: 'joiner', displayName: 'alice​ ' },
      { uid: 'leo', displayName: 'Leo' },
    ];
    expect([...findNameCollisions(members)].sort()).toEqual(['joiner', 'owner']);
  });
});

describe('timeline filters (F2)', () => {
  const entry = {
    items: [{ kind: 'med' as const, text: 'Tablets', value: '2' }],
    followUps: [] as string[],
  };
  it('has the nine filters in guide order', () => {
    expect(ENTRY_FILTERS).toEqual([
      'all',
      'med',
      'symptom',
      'meal',
      'mood',
      'vitals',
      'activity',
      'note',
      'followups',
    ]);
  });
  it('matches by kind and follow-ups', () => {
    expect(matchesFilter(entry, 'all')).toBe(true);
    expect(matchesFilter(entry, 'med')).toBe(true);
    expect(matchesFilter(entry, 'meal')).toBe(false);
    expect(matchesFilter(entry, 'followups')).toBe(false);
    expect(matchesFilter({ ...entry, followUps: ['Call GP'] }, 'followups')).toBe(true);
  });
});

describe('redaction token highlighting', () => {
  it('mirrors shared/redaction/rules.json tokenRegex', () => {
    expect(TOKEN_SOURCE).toBe(rules.tokenRegex);
  });
  it('splits tokens from text without losing characters', () => {
    const text = '[PERSON_1] took 2 tablets, call [PHONE_1]. [NOTATOKEN_1] [PERSON_x]';
    const parts = splitRedactionTokens(text);
    expect(parts.map((p) => p.text).join('')).toBe(text);
    expect(parts.filter((p) => p.token).map((p) => p.text)).toEqual(['[PERSON_1]', '[PHONE_1]']);
  });
});
