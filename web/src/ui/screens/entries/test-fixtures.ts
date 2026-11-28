/** Fictional fixtures for the Log / Timeline screen tests (no real people, no Firebase). */
import { vi } from 'vitest';
import type { Firestore } from 'firebase/firestore';
import type { RouterContext } from '../../../ai/router';
import type { DataCtx } from '../../../data/ctx';
import type { EntriesHookState, LiveState } from '../../../data/hooks';
import type { Entry, Handoff, Member } from '../../../model';
import { fakeCircleSession, TEST_UID, testCircle, testMe } from '../../../test/fakeSession';
import type { Session } from '../../../app/session-context';

export const testCtx: DataCtx = { uid: TEST_UID, db: {} as unknown as Firestore };

export const leo: Member = {
  uid: 'uid-leo',
  role: 'member',
  displayName: 'Leo',
  joinedAt: new Date(2026, 10, 21, 9, 0),
};

/** Today at hh:mm (local). Only the calendar day matters to the screens. */
export function todayAt(h: number, m = 0): Date {
  const n = new Date();
  return new Date(n.getFullYear(), n.getMonth(), n.getDate(), h, m);
}

export function daysAgoAt(days: number, h: number, m = 0): Date {
  const n = new Date();
  return new Date(n.getFullYear(), n.getMonth(), n.getDate() - days, h, m);
}

export function entry(id: string, overrides: Partial<Entry> = {}): Entry {
  return {
    id,
    authorUid: leo.uid,
    authorName: leo.displayName,
    createdAt: null,
    occurredAt: todayAt(9, 10),
    items: [{ kind: 'note', text: `Note ${id}`, value: '' }],
    followUps: [],
    redFlag: false,
    source: 'on_device',
    modelVersion: 'gemini-nano',
    edited: false,
    pending: false,
    ...overrides,
  };
}

export function entriesState(
  data: Entry[],
  overrides: Partial<EntriesHookState> = {},
): EntriesHookState {
  return {
    data,
    loading: false,
    error: null,
    fromCache: false,
    hasMore: false,
    loadingEarlier: false,
    loadEarlier: vi.fn(() => Promise.resolve(false)),
    ...overrides,
  };
}

export function handoffsState(data: Handoff[]): LiveState<Handoff[]> {
  return { data, loading: false, error: null, fromCache: false };
}

export function makeRouterCtx(onStage?: RouterContext['onStage']): RouterContext {
  return {
    settings: { mode: 'smart', cloudConsent: 'ask', privateWords: [] },
    redaction: { recipientAlias: testCircle.recipientAlias, memberNames: [], privateWords: [] },
    consent: () => Promise.resolve(false),
    onStage,
    timeZone: 'UTC',
  };
}

/** Signed in, active circle, the user (Maya) is the owner; Leo is a member. */
export function readySession(overrides: Partial<Session> = {}): Session {
  return fakeCircleSession({
    ctx: testCtx,
    members: [testMe, leo],
    routerContext: vi.fn((onStage?: RouterContext['onStage']) => makeRouterCtx(onStage)),
    sentTexts: new Map(),
    ...overrides,
  });
}
