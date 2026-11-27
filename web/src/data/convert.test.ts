import { describe, expect, it } from 'vitest';
import { Timestamp } from 'firebase/firestore';
import {
  sortMembers,
  toCircle,
  toDate,
  toDigest,
  toEntry,
  toHandoff,
  toMember,
  toMembership,
  toRouteSource,
  toSource,
} from './convert';

const T = Timestamp.fromMillis(Date.UTC(2026, 10, 27, 9, 30));

describe('toDate', () => {
  it('handles Timestamp, Date, {seconds,nanoseconds} and rejects junk', () => {
    expect(toDate(T)?.toISOString()).toBe('2026-11-27T09:30:00.000Z');
    expect(toDate(new Date(0))?.getTime()).toBe(0);
    expect(toDate({ seconds: 1, nanoseconds: 5e8 })?.getTime()).toBe(1500);
    expect(toDate(null)).toBeNull();
    expect(toDate('2026-11-27')).toBeNull();
    expect(toDate(new Date(NaN))).toBeNull();
  });
});

describe('toCircle / toMember / toMembership', () => {
  it('maps a circle doc and a tombstone', () => {
    expect(toCircle('c1', { name: 'Mum care', recipientAlias: 'Mum', createdBy: 'u1', demo: false, schemaVersion: 1 })).toEqual({
      id: 'c1',
      name: 'Mum care',
      recipientAlias: 'Mum',
      createdBy: 'u1',
      demo: false,
      deleted: false,
    });
    expect(toCircle('c1', { name: '', recipientAlias: '', createdBy: 'u1', demo: true, deleted: true })).toMatchObject({
      deleted: true,
      demo: true,
      name: '',
    });
    expect(toCircle('c1', undefined)).toBeNull();
    expect(toCircle('c1', { name: 'x' })).toBeNull(); // no createdBy
  });

  it('maps members and mirrors; rejects unknown roles', () => {
    expect(toMember('u1', { role: 'owner', displayName: 'Sam', joinedAt: T })).toEqual({
      uid: 'u1',
      role: 'owner',
      displayName: 'Sam',
      joinedAt: T.toDate(),
    });
    expect(toMember('u1', { role: 'member', displayName: 'Bea', joinedAt: null })?.joinedAt).toBeNull();
    expect(toMember('u1', { role: 'admin', displayName: 'x' })).toBeNull();
    expect(toMembership('c1', { circleId: 'c1', name: 'Mum care', role: 'member' })).toEqual({
      circleId: 'c1',
      name: 'Mum care',
      role: 'member',
    });
    expect(toMembership('c1', { name: 'x', role: 'x' })).toBeNull();
  });

  it('sorts members owner first, then by join time, pending last', () => {
    const list = sortMembers([
      { uid: 'b', role: 'member', displayName: 'B', joinedAt: null },
      { uid: 'c', role: 'member', displayName: 'C', joinedAt: new Date(2) },
      { uid: 'a', role: 'owner', displayName: 'A', joinedAt: new Date(5) },
      { uid: 'd', role: 'member', displayName: 'D', joinedAt: new Date(1) },
    ]);
    expect(list.map((m) => m.uid)).toEqual(['a', 'd', 'c', 'b']);
  });
});

describe('toEntry', () => {
  const doc = {
    authorUid: 'u1',
    authorName: 'Sam',
    createdAt: T,
    occurredAt: T,
    items: [
      { kind: 'med', text: 'Tablets', value: '2' },
      { kind: 'bogus', text: 'Odd', value: 5 },
      'not a map',
      { kind: 'meal', text: '', value: '' },
    ],
    followUps: ['Call GP', 3],
    redFlag: true,
    source: 'cloud',
    modelVersion: 'gemini',
    edited: false,
  };

  it('maps a valid doc and skips malformed items defensively', () => {
    const e = toEntry('e1', doc, true);
    expect(e).toMatchObject({ id: 'e1', authorUid: 'u1', authorName: 'Sam', redFlag: true, source: 'cloud', pending: true });
    expect(e?.items).toEqual([
      { kind: 'med', text: 'Tablets', value: '2' },
      { kind: 'note', text: 'Odd', value: '' },
    ]);
    expect(e?.followUps).toEqual(['Call GP']);
    expect(e?.occurredAt.getTime()).toBe(T.toMillis());
    expect(e && 'rawNote' in e).toBe(false);
    expect(toEntry('e1', { ...doc, rawNote: 'raw' }, false)?.rawNote).toBe('raw');
  });

  it('pending entry with no createdAt yet -> null createdAt; unknown source -> none', () => {
    expect(toEntry('e1', { ...doc, createdAt: null, source: 'x' }, true)).toMatchObject({ createdAt: null, source: 'none' });
  });

  it('returns null without occurredAt or authorUid', () => {
    expect(toEntry('e1', { ...doc, occurredAt: 'yesterday' }, false)).toBeNull();
    expect(toEntry('e1', { ...doc, authorUid: undefined }, false)).toBeNull();
    expect(toEntry('e1', undefined, false)).toBeNull();
  });
});

describe('toHandoff / toDigest / sources', () => {
  it('maps handoffs and digests', () => {
    expect(
      toHandoff('h1', { authorUid: 'u1', createdAt: T, fromTime: T, toTime: T, text: 'Since last shift', source: 'on_device', modelVersion: 'nano' }),
    ).toMatchObject({ id: 'h1', text: 'Since last shift', source: 'on_device' });
    expect(toHandoff('h1', { authorUid: 'u1', fromTime: T })).toBeNull();
    expect(
      toDigest('d1', { authorUid: 'u1', createdAt: T, weekStart: T, summary: 'ok', patterns: ['p'], doctorQuestions: ['q'], partial: true, source: 'seed', modelVersion: '' }),
    ).toMatchObject({ id: 'd1', patterns: ['p'], doctorQuestions: ['q'], partial: true, source: 'none' });
  });

  it('source helpers', () => {
    expect(toSource('seed')).toBe('seed');
    expect(toSource('x')).toBe('none');
    expect(toRouteSource('cloud')).toBe('cloud');
    expect(toRouteSource('seed')).toBe('none');
  });
});
