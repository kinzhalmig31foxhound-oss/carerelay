// Pure tests for the window maths (F3, F9) and the range query shape (SDK mocked; the real query
// against the rules runs in range.emu.test.ts).
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Firestore } from 'firebase/firestore';

const sdk = vi.hoisted(() => ({
  getDocs: vi.fn(),
  collection: vi.fn((_db: unknown, ...path: string[]) => ({ path: path.join('/') })),
  where: vi.fn((field: string, op: string, value: unknown) => ({
    type: 'where',
    field,
    op,
    value,
  })),
  orderBy: vi.fn((field: string, dir: string) => ({ type: 'orderBy', field, dir })),
  limit: vi.fn((n: number) => ({ type: 'limit', n })),
  query: vi.fn((ref: unknown, ...constraints: unknown[]) => ({ ref, constraints })),
}));

vi.mock('firebase/firestore', async (importOriginal) => ({
  ...(await importOriginal<typeof import('firebase/firestore')>()),
  getDocs: sdk.getDocs,
  collection: sdk.collection,
  where: sdk.where,
  orderBy: sdk.orderBy,
  limit: sdk.limit,
  query: sdk.query,
}));

import { Timestamp } from 'firebase/firestore';
import { DataError, MESSAGES } from './errors';
import {
  clampMax,
  digestWindow,
  handoffWindow,
  listEntriesBetween,
  RANGE_MAX,
  type HandoffWindowChoice,
} from './range';

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const NOW = new Date(Date.UTC(2026, 10, 28, 18, 0));
const ctx = { db: {} as unknown as Firestore, uid: 'uid-me' };

describe('handoffWindow (F3)', () => {
  it.each<[HandoffWindowChoice, number]>([
    [6, 6],
    [12, 12],
    [24, 24],
  ])('%s h = the last %s hours ending now', (choice, hours) => {
    const w = handoffWindow(choice, new Date(NOW.getTime() - HOUR), NOW);
    expect(w.to.getTime()).toBe(NOW.getTime());
    expect(w.from.getTime()).toBe(NOW.getTime() - hours * HOUR);
  });

  it('since last handoff starts at the last handoff', () => {
    const last = new Date(NOW.getTime() - 3 * HOUR);
    expect(handoffWindow('since', last, NOW)).toEqual({ from: last, to: NOW });
  });

  it('since last handoff is capped to 24 h', () => {
    const w = handoffWindow('since', new Date(NOW.getTime() - 3 * DAY), NOW);
    expect(w.from.getTime()).toBe(NOW.getTime() - 24 * HOUR);
  });

  it('no handoff yet -> the last 24 h', () => {
    expect(handoffWindow('since', null, NOW).from.getTime()).toBe(NOW.getTime() - 24 * HOUR);
  });

  it('a last handoff in the future (clock skew) gives an empty window at now', () => {
    const w = handoffWindow('since', new Date(NOW.getTime() + HOUR), NOW);
    expect(w.from.getTime()).toBe(NOW.getTime());
    expect(w.to.getTime()).toBe(NOW.getTime());
  });

  it('an invalid last handoff date falls back to 24 h', () => {
    const w = handoffWindow('since', new Date(NaN), NOW);
    expect(w.from.getTime()).toBe(NOW.getTime() - 24 * HOUR);
  });

  it('returns new Date objects (callers may keep them)', () => {
    const w = handoffWindow(6, null, NOW);
    expect(w.to).not.toBe(NOW);
  });
});

describe('digestWindow (F9)', () => {
  it('this week = the 7 days ending now', () => {
    const w = digestWindow('this', NOW);
    expect(w.to.getTime()).toBe(NOW.getTime());
    expect(w.from.getTime()).toBe(NOW.getTime() - 7 * DAY);
  });

  it('last week = the 7 days before, not overlapping this week', () => {
    const w = digestWindow('last', NOW);
    const thisWeek = digestWindow('this', NOW);
    expect(w.from.getTime()).toBe(NOW.getTime() - 14 * DAY);
    expect(w.to.getTime()).toBe(thisWeek.from.getTime() - 1);
  });
});

describe('clampMax', () => {
  it.each([
    [10, 10],
    [0, 1],
    [-5, 1],
    [2.7, 2],
    [10_000, RANGE_MAX],
    [NaN, RANGE_MAX],
    [Infinity, RANGE_MAX],
  ])('%s -> %s', (input, out) => {
    expect(clampMax(input)).toBe(out);
  });
});

function docSnap(id: string, data: Record<string, unknown>, pending = false) {
  return { id, data: () => data, metadata: { hasPendingWrites: pending } };
}

describe('listEntriesBetween (query shape, SDK mocked)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('one query: occurredAt >= from, <= to, newest first, limit; converts and skips bad docs', async () => {
    const from = new Date(NOW.getTime() - 6 * HOUR);
    const good = {
      authorUid: 'uid-leo',
      authorName: 'Leo',
      occurredAt: Timestamp.fromMillis(NOW.getTime() - HOUR),
      createdAt: null,
      items: [{ kind: 'meal', text: 'Lunch', value: 'half' }],
      followUps: [],
      redFlag: false,
      source: 'on_device',
      modelVersion: 'nano',
      edited: false,
    };
    sdk.getDocs.mockResolvedValue({
      docs: [docSnap('e1', good, true), docSnap('bad', { authorUid: '' })],
    });
    const list = await listEntriesBetween(ctx, 'c1', from, NOW, 50);

    expect(sdk.collection).toHaveBeenCalledWith(ctx.db, 'circles', 'c1', 'entries');
    expect(sdk.getDocs).toHaveBeenCalledTimes(1);
    const q = sdk.getDocs.mock.calls[0]?.[0] as { constraints: Record<string, unknown>[] };
    expect(q.constraints).toEqual([
      { type: 'where', field: 'occurredAt', op: '>=', value: Timestamp.fromMillis(from.getTime()) },
      { type: 'where', field: 'occurredAt', op: '<=', value: Timestamp.fromMillis(NOW.getTime()) },
      { type: 'orderBy', field: 'occurredAt', dir: 'desc' },
      { type: 'limit', n: 50 },
    ]);
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ id: 'e1', authorName: 'Leo', pending: true });
  });

  it('defaults to limit(500)', async () => {
    sdk.getDocs.mockResolvedValue({ docs: [] });
    await listEntriesBetween(ctx, 'c1', new Date(NOW.getTime() - HOUR), NOW);
    expect(sdk.limit).toHaveBeenCalledWith(RANGE_MAX);
  });

  it('empty or invalid window -> [] without a read', async () => {
    expect(await listEntriesBetween(ctx, 'c1', NOW, new Date(NOW.getTime() - 1))).toEqual([]);
    expect(await listEntriesBetween(ctx, 'c1', new Date(NaN), NOW)).toEqual([]);
    expect(sdk.getDocs).not.toHaveBeenCalled();
  });

  it('maps permission-denied to the plain "not in this circle" message', async () => {
    sdk.getDocs.mockRejectedValue({ code: 'permission-denied' });
    const err: unknown = await listEntriesBetween(ctx, 'c1', new Date(0), NOW).catch(
      (e: unknown) => e,
    );
    expect(err).toBeInstanceOf(DataError);
    expect((err as DataError).code).toBe('permission');
    expect((err as DataError).message).toBe(MESSAGES.notMember);
  });

  it('maps unavailable to the offline message', async () => {
    sdk.getDocs.mockRejectedValue({ code: 'unavailable' });
    const err: unknown = await listEntriesBetween(ctx, 'c1', new Date(0), NOW).catch(
      (e: unknown) => e,
    );
    expect((err as DataError).code).toBe('offline');
  });
});
