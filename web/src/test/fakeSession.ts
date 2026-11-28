/**
 * Test helper: a static Session value for screen tests (no Firebase). Override any field.
 * Screens read the session with useSession(); renderRoute() wraps the router with this value.
 */
import type { Session } from '../app/session-context';
import { DEFAULT_SETTINGS } from '../ai/settings';
import type { Circle, Member } from '../model';

export const TEST_UID = 'uid-me';

export const testCircle: Circle = {
  id: 'circle-1',
  name: "Dad's care",
  recipientAlias: 'Dad',
  createdBy: TEST_UID,
  demo: false,
  deleted: false,
};

export const testMe: Member = {
  uid: TEST_UID,
  role: 'owner',
  displayName: 'Maya',
  joinedAt: new Date('2026-11-20T10:00:00Z'),
};

/** A signed-out, circle-less session (what screens see before Firebase starts). */
export function fakeSession(overrides: Partial<Session> = {}): Session {
  return {
    ctx: null,
    booting: false,
    startError: null,
    profile: null,
    profileLoaded: false,
    refreshProfile: () => Promise.resolve(),
    memberships: [],
    membershipsLoading: true,
    activeCircleId: null,
    selectCircle: () => undefined,
    circle: null,
    circleLoading: false,
    members: [],
    me: undefined,
    isOwner: false,
    settings: { ...DEFAULT_SETTINGS, privateWords: [] },
    online: true,
    requestConsent: () => Promise.resolve(false),
    pendingConsent: null,
    routerContext: () => null,
    sentTexts: new Map(),
    ...overrides,
  };
}

/** A session with an active circle where the user is the owner (ctx stays null: no Firestore). */
export function fakeCircleSession(overrides: Partial<Session> = {}): Session {
  return fakeSession({
    profile: { displayName: testMe.displayName, activeCircleId: testCircle.id },
    profileLoaded: true,
    memberships: [{ circleId: testCircle.id, name: testCircle.name, role: 'owner' }],
    membershipsLoading: false,
    activeCircleId: testCircle.id,
    circle: testCircle,
    members: [testMe],
    me: testMe,
    isOwner: true,
    ...overrides,
  });
}
