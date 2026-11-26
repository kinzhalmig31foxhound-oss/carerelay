// Guide 15.2: 8 collections (+ bans, added for review M7) x 5 actors x 5 ops, generated programmatically.
// Expected allow/deny comes from the "Who" column of guide 8.2.
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import { assertFails, assertSucceeds, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  type Firestore,
} from 'firebase/firestore';
import {
  ACTORS,
  ANON,
  BANNED,
  C1,
  DAY,
  INVITE,
  MEMBER,
  OWNER,
  admin,
  circleDoc,
  db,
  digestDoc,
  entryDoc,
  handoffDoc,
  makeEnv,
  seed,
  ts,
  type ActorName,
} from './helpers';

type Op = 'get' | 'list' | 'create' | 'update' | 'delete';
interface OpSpec {
  allow: ActorName[];
  setup?: (f: Firestore) => Promise<unknown>;
  run: (f: Firestore, uid: string) => Promise<unknown>;
}
type CollectionSpec = Record<Op, OpSpec>;

const ALL_SIGNED_IN: ActorName[] = ['owner', 'member', 'non-member', 'other user'];
const CIRCLE_MEMBERS: ActorName[] = ['owner', 'member'];

const MATRIX: Record<string, CollectionSpec> = {
  // users/{alice}: owner only (alice is the "owner" actor)
  users: {
    get: { allow: ['owner'], run: (f) => getDoc(doc(f, `users/${OWNER}`)) },
    list: { allow: [], run: (f) => getDocs(collection(f, 'users')) },
    create: {
      allow: ['owner'],
      setup: (f) => deleteDoc(doc(f, `users/${OWNER}`)),
      run: (f) => setDoc(doc(f, `users/${OWNER}`), { displayName: 'Alice', createdAt: serverTimestamp() }),
    },
    update: { allow: ['owner'], run: (f) => updateDoc(doc(f, `users/${OWNER}`), { displayName: 'Alice B' }) },
    delete: { allow: ['owner'], run: (f) => deleteDoc(doc(f, `users/${OWNER}`)) },
  },
  // users/{alice}/memberships/{c1}: owner of the user doc only; no update
  memberships: {
    get: { allow: ['owner'], run: (f) => getDoc(doc(f, `users/${OWNER}/memberships/${C1}`)) },
    list: { allow: ['owner'], run: (f) => getDocs(collection(f, `users/${OWNER}/memberships`)) },
    create: {
      allow: ['owner'],
      setup: (f) => deleteDoc(doc(f, `users/${OWNER}/memberships/${C1}`)),
      run: (f) =>
        setDoc(doc(f, `users/${OWNER}/memberships/${C1}`), { circleId: C1, name: 'Smith family', role: 'owner' }),
    },
    update: {
      allow: [],
      run: (f) => updateDoc(doc(f, `users/${OWNER}/memberships/${C1}`), { name: 'Renamed' }),
    },
    delete: { allow: ['owner'], run: (f) => deleteDoc(doc(f, `users/${OWNER}/memberships/${C1}`)) },
  },
  // invites/{code}: any signed-in user may get by code; circle owner creates; creator deletes; no list
  invites: {
    get: { allow: ALL_SIGNED_IN, run: (f) => getDoc(doc(f, `invites/${INVITE}`)) },
    list: { allow: [], run: (f) => getDocs(collection(f, 'invites')) },
    create: {
      allow: ['owner'],
      run: (f, uid) =>
        setDoc(doc(f, 'invites/NEWCDE2345'), {
          circleId: C1,
          circleName: 'Smith family',
          createdBy: uid,
          createdAt: serverTimestamp(),
          expiresAt: ts(6 * DAY),
        }),
    },
    update: { allow: [], run: (f) => updateDoc(doc(f, `invites/${INVITE}`), { expiresAt: ts(2 * DAY) }) },
    delete: { allow: ['owner'], run: (f) => deleteDoc(doc(f, `invites/${INVITE}`)) },
  },
  // circles/{c1}: members read; any signed-in user creates their own circle (8.4 batch);
  // owner updates name/alias; owner deletes; no list
  circles: {
    get: { allow: CIRCLE_MEMBERS, run: (f) => getDoc(doc(f, `circles/${C1}`)) },
    list: { allow: [], run: (f) => getDocs(collection(f, 'circles')) },
    create: {
      allow: ALL_SIGNED_IN,
      run: (f, uid) => {
        const cid = `new-${uid}`;
        const b = writeBatch(f);
        b.set(doc(f, `circles/${cid}`), { ...circleDoc(uid), createdAt: serverTimestamp() });
        b.set(doc(f, `circles/${cid}/members/${uid}`), {
          role: 'owner',
          displayName: 'Me',
          joinedAt: serverTimestamp(),
        });
        b.set(doc(f, `users/${uid}/memberships/${cid}`), { circleId: cid, name: 'Smith family', role: 'owner' });
        return b.commit();
      },
    },
    update: { allow: ['owner'], run: (f) => updateDoc(doc(f, `circles/${C1}`), { name: 'Smith-Khan family' }) },
    // M8: hard delete is denied for everyone; "delete circle" is the owner's tombstone update.
    delete: { allow: [], run: (f) => deleteDoc(doc(f, `circles/${C1}`)) },
  },
  // circles/{c1}/members/{m}: members read; self-create via a valid invite; never update;
  // self or owner delete. Target for get/update/delete is bob's member doc.
  members: {
    get: { allow: CIRCLE_MEMBERS, run: (f) => getDoc(doc(f, `circles/${C1}/members/${MEMBER}`)) },
    list: { allow: CIRCLE_MEMBERS, run: (f) => getDocs(collection(f, `circles/${C1}/members`)) },
    create: {
      // owner and member already have a member doc (a second write is an update -> denied)
      allow: ['non-member', 'other user'],
      run: (f, uid) =>
        setDoc(doc(f, `circles/${C1}/members/${uid}`), {
          role: 'member',
          displayName: 'Joiner',
          joinedAt: serverTimestamp(),
          inviteCode: INVITE,
        }),
    },
    update: {
      allow: [],
      run: (f) => updateDoc(doc(f, `circles/${C1}/members/${MEMBER}`), { displayName: 'Bobby' }),
    },
    // self leaves with a plain delete; the owner removes with delete + ban + invite revocation
    // stamp in one batch (M7)
    delete: {
      allow: CIRCLE_MEMBERS,
      run: (f, uid) => {
        if (uid !== OWNER) return deleteDoc(doc(f, `circles/${C1}/members/${MEMBER}`));
        const b = writeBatch(f);
        b.delete(doc(f, `circles/${C1}/members/${MEMBER}`));
        b.set(doc(f, `circles/${C1}/bans/${MEMBER}`), { bannedBy: uid, createdAt: serverTimestamp() });
        b.update(doc(f, `circles/${C1}`), { invitesValidAfter: serverTimestamp() }); // M7: revoke codes
        return b.commit();
      },
    },
  },
  // circles/{c1}/bans/{uid} (M7): owner only for every op except update (never).
  bans: {
    get: { allow: ['owner'], run: (f) => getDoc(doc(f, `circles/${C1}/bans/${BANNED}`)) },
    list: { allow: ['owner'], run: (f) => getDocs(collection(f, `circles/${C1}/bans`)) },
    create: {
      allow: ['owner'],
      run: (f, uid) =>
        setDoc(doc(f, `circles/${C1}/bans/gina`), { bannedBy: uid, createdAt: serverTimestamp() }),
    },
    update: {
      allow: [],
      run: (f) => updateDoc(doc(f, `circles/${C1}/bans/${BANNED}`), { createdAt: serverTimestamp() }),
    },
    delete: { allow: ['owner'], run: (f) => deleteDoc(doc(f, `circles/${C1}/bans/${BANNED}`)) },
  },
  // entries: members read; members create own; author updates allowed fields; author or owner deletes
  entries: {
    get: { allow: CIRCLE_MEMBERS, run: (f) => getDoc(doc(f, `circles/${C1}/entries/e1`)) },
    list: { allow: CIRCLE_MEMBERS, run: (f) => getDocs(collection(f, `circles/${C1}/entries`)) },
    create: {
      allow: CIRCLE_MEMBERS,
      run: (f, uid) =>
        setDoc(doc(f, `circles/${C1}/entries/new`), { ...entryDoc(uid), createdAt: serverTimestamp() }),
    },
    update: {
      allow: ['member'],
      run: (f) =>
        updateDoc(doc(f, `circles/${C1}/entries/e1`), {
          items: [{ kind: 'meal', text: 'Ate lunch', value: '' }],
          edited: true,
        }),
    },
    delete: { allow: CIRCLE_MEMBERS, run: (f) => deleteDoc(doc(f, `circles/${C1}/entries/e1`)) },
  },
  // handoffs: members read/create own; never update; author or owner deletes
  handoffs: {
    get: { allow: CIRCLE_MEMBERS, run: (f) => getDoc(doc(f, `circles/${C1}/handoffs/h1`)) },
    list: { allow: CIRCLE_MEMBERS, run: (f) => getDocs(collection(f, `circles/${C1}/handoffs`)) },
    create: {
      allow: CIRCLE_MEMBERS,
      run: (f, uid) =>
        setDoc(doc(f, `circles/${C1}/handoffs/new`), { ...handoffDoc(uid), createdAt: serverTimestamp() }),
    },
    update: { allow: [], run: (f) => updateDoc(doc(f, `circles/${C1}/handoffs/h1`), { text: 'Changed' }) },
    delete: { allow: CIRCLE_MEMBERS, run: (f) => deleteDoc(doc(f, `circles/${C1}/handoffs/h1`)) },
  },
  // digests: same as handoffs
  digests: {
    get: { allow: CIRCLE_MEMBERS, run: (f) => getDoc(doc(f, `circles/${C1}/digests/d1`)) },
    list: { allow: CIRCLE_MEMBERS, run: (f) => getDocs(collection(f, `circles/${C1}/digests`)) },
    create: {
      allow: CIRCLE_MEMBERS,
      run: (f, uid) =>
        setDoc(doc(f, `circles/${C1}/digests/new`), { ...digestDoc(uid), createdAt: serverTimestamp() }),
    },
    update: { allow: [], run: (f) => updateDoc(doc(f, `circles/${C1}/digests/d1`), { summary: 'Changed' }) },
    delete: { allow: CIRCLE_MEMBERS, run: (f) => deleteDoc(doc(f, `circles/${C1}/digests/d1`)) },
  },
};

const OPS: Op[] = ['get', 'list', 'create', 'update', 'delete'];

let env: RulesTestEnvironment;
beforeAll(async () => {
  env = await makeEnv();
});
afterAll(async () => {
  await env?.cleanup();
});
beforeEach(async () => {
  await seed(env);
});

// Sanity: the generated matrix must have exactly 9 x 5 x 5 = 225 cases.
const cases = Object.entries(MATRIX).flatMap(([col, spec]) =>
  OPS.flatMap((op) => ACTORS.map((a) => ({ col, op, actor: a, spec: spec[op] }))),
);
if (cases.length !== 225) throw new Error(`matrix has ${cases.length} cases, expected 225`);

describe('RULES matrix (15.2)', () => {
  for (const col of Object.keys(MATRIX)) {
    describe(col, () => {
      for (const op of OPS) {
        for (const actor of ACTORS) {
          const spec = MATRIX[col][op];
          const allowed = spec.allow.includes(actor.name);
          it(`${op} by ${actor.name} -> ${allowed ? 'ALLOW' : 'DENY'}`, async () => {
            if (spec.setup) await admin(env, spec.setup);
            const p = spec.run(db(env, actor.uid), actor.uid ?? ANON);
            await (allowed ? assertSucceeds(p) : assertFails(p));
          });
        }
      }
    });
  }
});
