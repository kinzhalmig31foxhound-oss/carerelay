// Shared fixture for the CareRelay Firestore rules tests (guide 15.2).
// Runs only against the local emulator, project demo-carerelay.
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { doc, setDoc, Timestamp, type Firestore } from 'firebase/firestore';

const here = dirname(fileURLToPath(import.meta.url));
// RULES_FILE override exists only for mutation checks (prove the tests can fail).
export const RULES_PATH = process.env.RULES_FILE ?? resolve(here, '../../firestore.rules');
export const PROJECT_ID = 'demo-carerelay';

export async function makeEnv(): Promise<RulesTestEnvironment> {
  if (!process.env.FIRESTORE_EMULATOR_HOST) {
    throw new Error(
      'FIRESTORE_EMULATOR_HOST is not set. Run via: firebase emulators:exec --only firestore,auth --project demo-carerelay "npx vitest run --dir tests/rules"',
    );
  }
  return initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: { rules: readFileSync(RULES_PATH, 'utf8') },
  });
}

// Actors of the 15.2 matrix.
export const OWNER = 'alice'; // owner of circle c1
export const MEMBER = 'bob'; // member of c1; author of e1/h1/d1
export const MEMBER2 = 'erin'; // second member of c1 (non-author member)
export const NONMEMBER = 'carol'; // signed in, in no circle
export const OTHER = 'dave'; // signed in, owner of a different family's circle c2
export const ANON = 'anon-uid'; // id used in paths for the unauthenticated actor

export type ActorName = 'unauthenticated' | 'owner' | 'member' | 'non-member' | 'other user';
export const ACTORS: ReadonlyArray<{ name: ActorName; uid: string | null }> = [
  { name: 'unauthenticated', uid: null },
  { name: 'owner', uid: OWNER },
  { name: 'member', uid: MEMBER },
  { name: 'non-member', uid: NONMEMBER },
  { name: 'other user', uid: OTHER },
];

export const BANNED = 'frank'; // removed from c1 by the owner and banned (M7)
export const DEMO = 'judge'; // anonymous demo user, owner of demo circle c3 (5.2 F5)

export const C1 = 'c1';
export const C2 = 'c2';
export const C3 = 'c3'; // demo: true circle owned by DEMO
export const INVITE = 'ABCDEFGHJK'; // valid invite to c1, 10 chars
export const INVITE_EXPIRED = 'EXPIRED001'; // expired invite to c1
export const INVITE_C2 = 'CIRCLE2INV'; // valid invite to c2 (wrong circle for c1)

export const MIN = 60 * 1000;
export const HOUR = 60 * MIN;
export const DAY = 24 * HOUR;
export const ts = (offsetMs = 0) => Timestamp.fromMillis(Date.now() + offsetMs);

export function db(env: RulesTestEnvironment, uid: string | null): Firestore {
  const ctx = uid ? env.authenticatedContext(uid) : env.unauthenticatedContext();
  return ctx.firestore() as unknown as Firestore;
}

// ---- valid payload builders (server-timestamp fields are added by callers) ----
export const userDoc = () => ({ displayName: 'Alice' });
export const circleDoc = (createdBy: string) => ({
  name: 'Smith family',
  recipientAlias: 'Grandma',
  createdBy,
  demo: false,
  schemaVersion: 1,
});
// Member displayNames as seeded below; entry authorName must equal the author's displayName (L2).
export const NAMES: Record<string, string> = {
  [OWNER]: 'Alice',
  [MEMBER]: 'Bob',
  [MEMBER2]: 'Erin',
  [OTHER]: 'Dave',
  [DEMO]: 'Judge',
};
export const entryDoc = (authorUid: string) => ({
  authorUid,
  authorName: NAMES[authorUid] ?? 'Someone',
  occurredAt: ts(-HOUR),
  items: [{ kind: 'med', text: 'Took metformin', value: '500 mg' }],
  followUps: ['Refill metformin by Friday'],
  redFlag: false,
  source: 'cloud',
  modelVersion: 'gemini-3.5-flash-lite',
  edited: false,
});
export const handoffDoc = (authorUid: string) => ({
  authorUid,
  fromTime: ts(-8 * HOUR),
  toTime: ts(),
  text: 'Since last shift:\n- Took tablets\nWatch for:\n- Nothing noted\nTo do:\n- Nothing noted',
  source: 'on_device',
  modelVersion: 'gemini-nano',
});
export const digestDoc = (authorUid: string) => ({
  authorUid,
  weekStart: ts(-7 * DAY),
  summary: 'A calm week.',
  patterns: ['Dizziness noted on 3 of 7 days'],
  doctorQuestions: ['Could the dizziness be related to the tablets?'],
  partial: false,
  source: 'cloud',
  modelVersion: 'gemini-3.8-flash',
});

/** Baseline data, written with rules disabled before every test. */
export async function seed(env: RulesTestEnvironment): Promise<void> {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const f = ctx.firestore() as unknown as Firestore;
    const now = ts();
    const w = (p: string, d: object) => setDoc(doc(f, p), d);
    await Promise.all([
      w(`users/${OWNER}`, { displayName: 'Alice', createdAt: now, activeCircleId: C1 }),
      w(`users/${MEMBER}`, { displayName: 'Bob', createdAt: now }),
      w(`users/${OTHER}`, { displayName: 'Dave', createdAt: now }),
      w(`users/${OWNER}/memberships/${C1}`, { circleId: C1, name: 'Smith family', role: 'owner' }),
      w(`users/${MEMBER}/memberships/${C1}`, { circleId: C1, name: 'Smith family', role: 'member' }),
      w(`users/${OTHER}/memberships/${C2}`, { circleId: C2, name: 'Jones family', role: 'owner' }),
      w(`circles/${C1}`, { ...circleDoc(OWNER), createdAt: now }),
      w(`circles/${C1}/members/${OWNER}`, { role: 'owner', displayName: 'Alice', joinedAt: now }),
      w(`circles/${C1}/members/${MEMBER}`, { role: 'member', displayName: 'Bob', joinedAt: now, inviteCode: INVITE }),
      w(`circles/${C1}/members/${MEMBER2}`, { role: 'member', displayName: 'Erin', joinedAt: now, inviteCode: INVITE }),
      w(`circles/${C2}`, { ...circleDoc(OTHER), name: 'Jones family', createdAt: now }),
      w(`circles/${C2}/members/${OTHER}`, { role: 'owner', displayName: 'Dave', joinedAt: now }),
      w(`invites/${INVITE}`, { circleId: C1, circleName: 'Smith family', createdBy: OWNER, createdAt: now, expiresAt: ts(6 * DAY) }),
      w(`invites/${INVITE_EXPIRED}`, { circleId: C1, circleName: 'Smith family', createdBy: OWNER, createdAt: ts(-8 * DAY), expiresAt: ts(-HOUR) }),
      w(`invites/${INVITE_C2}`, { circleId: C2, circleName: 'Jones family', createdBy: OTHER, createdAt: now, expiresAt: ts(6 * DAY) }),
      w(`circles/${C1}/entries/e1`, { ...entryDoc(MEMBER), createdAt: now }),
      w(`circles/${C1}/handoffs/h1`, { ...handoffDoc(MEMBER), createdAt: now }),
      w(`circles/${C1}/digests/d1`, { ...digestDoc(MEMBER), createdAt: now }),
      w(`circles/${C2}/entries/e2`, { ...entryDoc(OTHER), createdAt: now }),
      w(`circles/${C1}/bans/${BANNED}`, { bannedBy: OWNER, createdAt: now }),
      w(`circles/${C3}`, { ...circleDoc(DEMO), name: 'Demo -- Grandpa Joe (fictional)', recipientAlias: 'Grandpa Joe', demo: true, createdAt: now }),
      w(`circles/${C3}/members/${DEMO}`, { role: 'owner', displayName: 'Judge', joinedAt: now }),
    ]);
  });
}

/** Run a setup step with rules disabled (e.g. remove a doc so that a create is a real create). */
export async function admin(
  env: RulesTestEnvironment,
  fn: (f: Firestore) => Promise<unknown>,
): Promise<void> {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await fn(ctx.firestore() as unknown as Firestore);
  });
}
