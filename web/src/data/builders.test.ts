// Unit tests for the exact write shapes (contract 7, 8, F5 seed) and client-side limits.
import { describe, expect, it } from 'vitest';
import { Timestamp } from 'firebase/firestore';
import { DataError, MESSAGES, toDataError } from './errors';
import { checkOccurredAt, cleanItems, cleanStrings, DAY_MS, MINUTE_MS, requiredText } from './sanitize';
import { buildEntryDoc, type NewEntry } from './entries';
import { buildHandoffDoc } from './handoffs';
import { buildDigestDoc } from './digests';
import { buildSeedDoc, dueSeedEntries, seedEntries, seedOccurredAt, SEED_BATCH } from './demo';
import { chunk } from './sync';

const NOW = Date.UTC(2026, 10, 28, 12, 0);

function thrown(fn: () => unknown): DataError {
  try {
    fn();
  } catch (e) {
    return toDataError(e);
  }
  throw new Error('expected a throw');
}

describe('clipping helpers', () => {
  it('requiredText trims, clips and rejects empty', () => {
    expect(requiredText('  Sam  ', 40)).toBe('Sam');
    expect(requiredText('x'.repeat(50), 40)).toHaveLength(40);
    expect(thrown(() => requiredText('   ', 40)).code).toBe('invalid');
  });

  it('never splits a surrogate pair (emoji at the limit)', () => {
    const s = `${'a'.repeat(119)}\u{1F600}`; // 121 UTF-16 units
    const t = requiredText(s, 120);
    expect(t).toBe('a'.repeat(119));
  });

  it('cleanStrings drops empties and non-strings, clips and caps the count', () => {
    expect(cleanStrings([' a ', '', 3, 'b'.repeat(130), 'c', 'd', 'e'], 120, 4)).toEqual(['a', 'b'.repeat(120), 'c', 'd']);
    expect(cleanStrings('nope', 120, 4)).toEqual([]);
  });

  it('cleanItems keeps exactly {kind,text,value}, max 8, unknown kind -> note', () => {
    const items = cleanItems([
      { kind: 'med', text: ' Tablets ', value: ' 2 ', extra: 'drop me' },
      { kind: 'weird', text: 'x', value: undefined },
      { kind: 'meal', text: '   ', value: 'v' },
      ...Array.from({ length: 10 }, (_, i) => ({ kind: 'note', text: `n${i}`, value: '' })),
    ]);
    expect(items).toHaveLength(8);
    expect(items[0]).toEqual({ kind: 'med', text: 'Tablets', value: '2' });
    expect(items[1]).toEqual({ kind: 'note', text: 'x', value: '' });
    expect(Object.keys(items[0] as object)).toEqual(['kind', 'text', 'value']);
  });

  it('occurredAt window: now-8d (+10 min margin) ... now+4 min', () => {
    expect(() => { checkOccurredAt(new Date(NOW), NOW); }).not.toThrow();
    expect(() => { checkOccurredAt(new Date(NOW - 7 * DAY_MS), NOW); }).not.toThrow();
    expect(thrown(() => { checkOccurredAt(new Date(NOW - 8 * DAY_MS), NOW); }).message).toBe(MESSAGES.tooOld);
    expect(thrown(() => { checkOccurredAt(new Date(NOW + 5 * MINUTE_MS), NOW); }).message).toBe(MESSAGES.inFuture);
    expect(() => { checkOccurredAt(new Date(NOW + 3 * MINUTE_MS), NOW); }).not.toThrow();
    expect(thrown(() => { checkOccurredAt(new Date(NaN), NOW); }).code).toBe('invalid');
  });
});

describe('buildEntryDoc (contract 7)', () => {
  const base: NewEntry = {
    occurredAt: new Date(NOW - 60 * MINUTE_MS),
    items: [{ kind: 'med', text: 'Tablets', value: '2' }],
    followUps: ['Refill'],
    redFlag: false,
    source: 'on_device',
    modelVersion: 'gemini-nano',
  };

  it('has exactly the contract keys in order; rawNote only when given', () => {
    const d = buildEntryDoc('u1', 'Sam', base, NOW);
    expect(Object.keys(d)).toEqual([
      'authorUid', 'authorName', 'createdAt', 'occurredAt', 'items', 'followUps', 'redFlag', 'source', 'modelVersion', 'edited',
    ]);
    expect(d.occurredAt).toBeInstanceOf(Timestamp);
    expect((d.occurredAt as Timestamp).toMillis()).toBe(NOW - 60 * MINUTE_MS);
    expect(d.edited).toBe(false);
    const withRaw = buildEntryDoc('u1', 'Sam', { ...base, rawNote: ` ${'r'.repeat(1300)} ` }, NOW);
    expect((withRaw.rawNote as string).length).toBe(1200);
  });

  it('clips modelVersion to 80; rejects seed source and empty content', () => {
    expect((buildEntryDoc('u1', 'Sam', { ...base, modelVersion: 'm'.repeat(100) }, NOW).modelVersion as string).length).toBe(80);
    expect(thrown(() => buildEntryDoc('u1', 'Sam', { ...base, source: 'seed' as never }, NOW)).code).toBe('invalid');
    expect(thrown(() => buildEntryDoc('u1', 'Sam', { ...base, items: [], followUps: [' '] }, NOW)).message).toBe(MESSAGES.emptyEntry);
    // follow-ups alone are enough
    expect(buildEntryDoc('u1', 'Sam', { ...base, items: [], followUps: ['Call GP'] }, NOW).items).toEqual([]);
  });
});

describe('buildHandoffDoc / buildDigestDoc (contract 8)', () => {
  it('handoff: exact keys, toTime clamped to now, fromTime <= toTime, text 1-1500', () => {
    const h = buildHandoffDoc('u1', { fromTime: new Date(NOW + 60_000), toTime: new Date(NOW + 3_600_000), text: ` ${'t'.repeat(1600)}`, source: 'cloud', modelVersion: 'g' }, NOW);
    expect(Object.keys(h)).toEqual(['authorUid', 'createdAt', 'fromTime', 'toTime', 'text', 'source', 'modelVersion']);
    expect(h.toTime.toMillis()).toBe(NOW);
    expect(h.fromTime.toMillis()).toBe(NOW);
    expect(h.text).toHaveLength(1500);
    expect(thrown(() => buildHandoffDoc('u1', { fromTime: new Date(NOW), text: '  ', source: 'none', modelVersion: '' }, NOW)).message).toBe(MESSAGES.emptyText);
  });

  it('digest: patterns <= 5 and questions <= 8, each clipped to 300; summary <= 600', () => {
    const d = buildDigestDoc('u1', {
      weekStart: new Date(NOW - 7 * DAY_MS),
      summary: 's'.repeat(700),
      patterns: Array.from({ length: 7 }, () => 'p'.repeat(400)),
      doctorQuestions: Array.from({ length: 10 }, () => 'q'.repeat(301)),
      partial: false,
      source: 'on_device',
      modelVersion: '',
    });
    expect(Object.keys(d)).toEqual(['authorUid', 'createdAt', 'weekStart', 'summary', 'patterns', 'doctorQuestions', 'partial', 'source', 'modelVersion']);
    expect(d.summary).toHaveLength(600);
    expect(d.patterns).toHaveLength(5);
    expect(d.doctorQuestions).toHaveLength(8);
    expect([...d.patterns, ...d.doctorQuestions].every((s) => s.length === 300)).toBe(true);
    expect(d.weekStart).toBeInstanceOf(Timestamp);
  });
});

describe('demo seed (F5)', () => {
  it('18 entries, personas only, within the last 3 days, <= 6 per batch', () => {
    const seeds = seedEntries();
    expect(seeds).toHaveLength(18);
    expect(new Set(seeds.map((s) => s.id)).size).toBe(18);
    expect(new Set(seeds.map((s) => s.authorName))).toEqual(new Set(['Maya', 'Leo', 'Aunt Rosa']));
    expect(seeds.every((s) => s.minutesAgo >= 0 && s.minutesAgo <= 3 * 24 * 60)).toBe(true);
    expect(chunk(seeds, SEED_BATCH).map((c) => c.length)).toEqual([6, 6, 6]);
    const d = buildSeedDoc('u1', seeds[0] as (typeof seeds)[number], NOW);
    expect(Object.keys(d)).toEqual([
      'authorUid', 'authorName', 'createdAt', 'occurredAt', 'items', 'followUps', 'redFlag', 'source', 'modelVersion', 'edited',
    ]);
    expect(d).toMatchObject({ authorUid: 'u1', source: 'seed', modelVersion: '', edited: false });
    expect(NOW - d.occurredAt.toMillis()).toBeLessThan(8 * DAY_MS);
  });

  it('m1: entries land at their local clock time, never in the future', () => {
    const now = new Date(2026, 10, 30, 10, 0).getTime(); // local 10:00
    const lunch = seedEntries().find((s) => s.items.some((i) => i.text.startsWith('Lunch')));
    expect(lunch).toMatchObject({ daysAgo: 0, at: '13:00' });
    // Today's 13:00 lunch has not happened at 10:00: it is skipped, the 07:30 entry is kept.
    const due = dueSeedEntries(now);
    expect(due.some((s) => s.id === lunch?.id)).toBe(false);
    expect(due.some((s) => s.daysAgo === 0 && s.at === '07:30')).toBe(true);
    expect(due.every((s) => seedOccurredAt(s, now) < now)).toBe(true);
    // Every entry from earlier days is due, at its own clock time.
    expect(due.filter((s) => s.daysAgo > 0)).toHaveLength(16);
    const first = seedEntries()[0];
    if (!first) throw new Error('no seed');
    const at = new Date(seedOccurredAt(first, now));
    expect([at.getHours(), at.getMinutes(), at.getDate()]).toEqual([8, 30, 27]);
    // At 14:00 all 18 are due.
    expect(dueSeedEntries(new Date(2026, 10, 30, 14, 0).getTime())).toHaveLength(18);
  });
});

describe('toDataError', () => {
  it('maps Firestore codes to plain-English typed errors', () => {
    expect(toDataError({ code: 'permission-denied' })).toMatchObject({ code: 'permission', message: MESSAGES.permission });
    expect(toDataError({ code: 'permission-denied' }, MESSAGES.banned).message).toBe(MESSAGES.banned);
    expect(toDataError({ code: 'unavailable' })).toMatchObject({ code: 'offline', message: MESSAGES.offline });
    expect(toDataError({ code: 'resource-exhausted' }).code).toBe('limit');
    expect(toDataError({ code: 'invalid-argument' }).code).toBe('invalid');
    expect(toDataError(new Error('boom'))).toMatchObject({ code: 'unknown', message: MESSAGES.unknown });
    const own = new DataError('not-valid-code', MESSAGES.codeNotValid);
    expect(toDataError(own)).toBe(own);
  });
});
