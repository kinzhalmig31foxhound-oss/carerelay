/** Fictional fixtures for component tests (no real people). */
import type { Entry, Member } from '../../../model';

export const XSS = '<img src=x onerror=alert(1)>';

export function makeEntry(overrides: Partial<Entry> = {}): Entry {
  return {
    id: 'e1',
    authorUid: 'uid-leo',
    authorName: 'Leo',
    createdAt: new Date(2026, 10, 28, 9, 12),
    occurredAt: new Date(2026, 10, 28, 9, 10),
    items: [
      { kind: 'med', text: 'Blood-pressure tablets', value: '2' },
      { kind: 'meal', text: 'Lunch', value: 'half' },
      { kind: 'symptom', text: 'Dizzy after tablets', value: '' },
    ],
    followUps: ['Refill metformin by Friday'],
    redFlag: false,
    source: 'on_device',
    modelVersion: 'gemini-nano',
    edited: false,
    pending: false,
    ...overrides,
  };
}

export function makeMember(overrides: Partial<Member> = {}): Member {
  return {
    uid: 'uid-leo',
    role: 'member',
    displayName: 'Leo',
    joinedAt: new Date(2026, 10, 26, 10, 0),
    ...overrides,
  };
}

/** list[i] that fails loudly instead of returning undefined (no non-null assertions in tests). */
export function at<T>(list: readonly T[], i: number): T {
  const v = list[i];
  if (v === undefined) throw new Error(`missing index ${i}`);
  return v;
}
