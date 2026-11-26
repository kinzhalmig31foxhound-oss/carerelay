// Security review P1 RETEST fixes (docs/security/REVIEW-P1-RETEST.md):
//   M7 (retest)  invite revocation by time: circles/{cid}.invitesValidAfter (RP-1a..1c)
//   N9           invites of a deleted / expired / revoked / demo circle are unreadable
//   N6           demo seed exception only for the circle creator; no invites or joins for demo circles (RP-2a..2d)
//   L2 residual  duplicate displayName is accepted by rules; the uid/role facts the UI relies on are enforced (RP-3a/3b)
// Every deny case has a matching boundary ALLOW case so a test cannot pass for the wrong reason.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { assertFails, assertSucceeds, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import {
  collection,
  deleteDoc,
  deleteField,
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
  BANNED,
  C1,
  C2,
  C3,
  DAY,
  DEMO,
  HOUR,
  INVITE,
  INVITE_EXPIRED,
  MEMBER,
  MEMBER2,
  MIN,
  NONMEMBER,
  OTHER,
  OWNER,
  admin,
  db,
  entryDoc,
  makeEnv,
  seed,
  ts,
} from './helpers';

type Expect = 'allow' | 'deny';
interface Case {
  id: string;
  as: string | null;
  expect: Expect;
  setup?: (f: Firestore) => Promise<unknown>;
  run: (f: Firestore) => Promise<unknown>;
}

const SV = () => serverTimestamp();
const NEWUID = 'frank2'; // the banned/removed person after a fresh anonymous sign-in (new uid)
const MALLORY = 'mallory'; // signed-in stranger who holds a code
const NEWCODE = 'NEWCDE2345'; // invite created after the revocation stamp
const DEMO_INVITE = 'DEMQWERTY2'; // invite to the demo circle c3 (planted with rules off)

// ---------- writers ----------
const newInvite = (f: Firestore, code: string, over: object = {}) =>
  setDoc(doc(f, `invites/${code}`), {
    circleId: C1,
    circleName: 'Smith family',
    createdBy: OWNER,
    createdAt: SV(),
    expiresAt: ts(6 * DAY),
    ...over,
  });
const join = (f: Firestore, uid: string, o: { code?: string; cid?: string; name?: string; displayName?: string } = {}) => {
  const cid = o.cid ?? C1;
  const b = writeBatch(f);
  b.set(doc(f, `circles/${cid}/members/${uid}`), {
    role: 'member',
    displayName: o.displayName ?? 'Joiner',
    joinedAt: SV(),
    inviteCode: o.code ?? INVITE,
  });
  b.set(doc(f, `users/${uid}/memberships/${cid}`), { circleId: cid, name: o.name ?? 'Smith family', role: 'member' });
  return b.commit();
};
const stamp = (f: Firestore, value: unknown = SV(), cid = C1) =>
  updateDoc(doc(f, `circles/${cid}`), { invitesValidAfter: value });
/** Owner's remove batch (contract section 5): delete member + ban + revocation stamp. */
const removeBatch = (f: Firestore, who: string, o: { stamp?: unknown | null } = {}) => {
  const b = writeBatch(f);
  b.delete(doc(f, `circles/${C1}/members/${who}`));
  b.set(doc(f, `circles/${C1}/bans/${who}`), { bannedBy: OWNER, createdAt: SV() });
  if (o.stamp !== null) b.update(doc(f, `circles/${C1}`), { invitesValidAfter: o.stamp ?? SV() });
  return b.commit();
};
const newEntry = (f: Firestore, over: object = {}, uid = MEMBER, cid = C1) =>
  setDoc(doc(f, `circles/${cid}/entries/n1`), { ...entryDoc(uid), createdAt: SV(), ...over });
const seedEntry = (f: Firestore, uid: string, over: object = {}) =>
  newEntry(f, { authorName: 'Aunt Rosa', source: 'seed', modelVersion: '', ...over }, uid, C3);

// ---------- admin-side setups (rules disabled) ----------
/** INVITE created 2 h ago, c1 stamped 1 h ago -> INVITE is revoked. */
const stampedAfterInvite = async (f: Firestore) => {
  await updateDoc(doc(f, `invites/${INVITE}`), { createdAt: ts(-2 * HOUR) });
  await updateDoc(doc(f, `circles/${C1}`), { invitesValidAfter: ts(-HOUR) });
};
/** c1 stamped 3 h ago, INVITE created 2 h ago -> INVITE is still valid. */
const stampedBeforeInvite = async (f: Firestore) => {
  await updateDoc(doc(f, `circles/${C1}`), { invitesValidAfter: ts(-3 * HOUR) });
  await updateDoc(doc(f, `invites/${INVITE}`), { createdAt: ts(-2 * HOUR) });
};
const stampedEqualInvite = async (f: Firestore) => {
  const t = ts(-HOUR);
  await updateDoc(doc(f, `circles/${C1}`), { invitesValidAfter: t });
  await updateDoc(doc(f, `invites/${INVITE}`), { createdAt: t });
};
const tombstoned = (f: Firestore) =>
  updateDoc(doc(f, `circles/${C1}`), { deleted: true, deletedAt: ts(), name: '', recipientAlias: '' });
const demoInvite = (f: Firestore) =>
  setDoc(doc(f, `invites/${DEMO_INVITE}`), {
    circleId: C3,
    circleName: 'Demo -- Grandpa Joe (fictional)',
    createdBy: DEMO,
    createdAt: ts(),
    expiresAt: ts(6 * DAY),
  });
/** A second member planted in the demo circle (only possible before this fix, or via the console). */
const demoHasMember = async (f: Firestore) => {
  await setDoc(doc(f, `circles/${C3}/members/${MALLORY}`), { role: 'member', displayName: 'Mallory', joinedAt: ts(), inviteCode: DEMO_INVITE });
};
const demoHasSecondOwner = async (f: Firestore) => {
  await setDoc(doc(f, `circles/${C3}/members/${MALLORY}`), { role: 'owner', displayName: 'Mallory', joinedAt: ts() });
};
const ghostInvite = (f: Firestore) =>
  setDoc(doc(f, 'invites/GHQSTCQDE2'), { circleId: 'ghost', circleName: 'Ghost', createdBy: OWNER, createdAt: ts(), expiresAt: ts(6 * DAY) });

const CASES: Case[] = [
  // ======================= M7 retest: revocation stamp on the circle =======================
  { id: 'REV-01 owner remove batch: delete + ban + stamp(request.time)', as: OWNER, expect: 'allow', run: (f) => removeBatch(f, MEMBER2) },
  { id: 'REV-02 owner remove batch without the stamp (delete + ban only)', as: OWNER, expect: 'deny', run: (f) => removeBatch(f, MEMBER2, { stamp: null }) },
  { id: 'REV-03 owner remove batch with a client-time stamp', as: OWNER, expect: 'deny', run: (f) => removeBatch(f, MEMBER2, { stamp: ts() }) },
  { id: 'REV-04 owner revokes all codes any time (stamp alone)', as: OWNER, expect: 'allow', run: (f) => stamp(f) },
  { id: 'REV-05 owner stamps a past client time (would un-revoke)', as: OWNER, expect: 'deny', run: (f) => stamp(f, ts(-DAY)) },
  { id: 'REV-06 owner stamps a future client time', as: OWNER, expect: 'deny', run: (f) => stamp(f, ts(DAY)) },
  { id: 'REV-07 owner stamps a non-timestamp', as: OWNER, expect: 'deny', run: (f) => stamp(f, 'now') },
  { id: 'REV-08 owner re-stamps later (moves the stamp forward)', as: OWNER, expect: 'allow', setup: stampedAfterInvite, run: (f) => stamp(f) },
  { id: 'REV-09 owner deletes the stamp field (would un-revoke)', as: OWNER, expect: 'deny', setup: stampedAfterInvite, run: (f) => stamp(f, deleteField()) },
  { id: 'REV-10 stamp + rename in one update', as: OWNER, expect: 'deny', run: (f) => updateDoc(doc(f, `circles/${C1}`), { invitesValidAfter: SV(), name: 'Smith-Khan family' }) },
  { id: 'REV-11 member stamps the circle', as: MEMBER, expect: 'deny', run: (f) => stamp(f) },
  { id: 'REV-12 owner of c2 stamps c1', as: OTHER, expect: 'deny', run: (f) => stamp(f) },
  { id: 'REV-13 non-member stamps c1', as: NONMEMBER, expect: 'deny', run: (f) => stamp(f) },
  { id: 'REV-14 unauthenticated stamps c1', as: null, expect: 'deny', run: (f) => stamp(f) },
  { id: 'REV-15 owner stamps a tombstoned circle', as: OWNER, expect: 'deny', setup: tombstoned, run: (f) => stamp(f) },
  { id: 'REV-16 circle create with a stamp field (not in the create key set)', as: NONMEMBER, expect: 'deny', run: (f) => { const b = writeBatch(f); b.set(doc(f, 'circles/cnew'), { name: 'N', recipientAlias: 'G', createdBy: NONMEMBER, createdAt: SV(), demo: false, schemaVersion: 1, invitesValidAfter: SV() }); b.set(doc(f, `circles/cnew/members/${NONMEMBER}`), { role: 'owner', displayName: 'Carol', joinedAt: SV() }); return b.commit(); } },
  // join vs the stamp
  { id: 'REV-17 RP-1b: removed user with a NEW uid + old code (stamp after invite)', as: NEWUID, expect: 'deny', setup: stampedAfterInvite, run: (f) => join(f, NEWUID) },
  { id: 'REV-18 stranger + old code (stamp after invite), member doc only', as: MALLORY, expect: 'deny', setup: stampedAfterInvite, run: (f) => setDoc(doc(f, `circles/${C1}/members/${MALLORY}`), { role: 'member', displayName: 'M', joinedAt: SV(), inviteCode: INVITE }) },
  { id: 'REV-19 invite createdAt == stamp (strictly after is required)', as: MALLORY, expect: 'deny', setup: stampedEqualInvite, run: (f) => join(f, MALLORY) },
  { id: 'REV-20 invite created after the stamp (boundary)', as: MALLORY, expect: 'allow', setup: stampedBeforeInvite, run: (f) => join(f, MALLORY) },
  { id: 'REV-21 circle never stamped: old code still joins (absent = no restriction)', as: MALLORY, expect: 'allow', run: (f) => join(f, MALLORY) },
  { id: 'REV-22 un-banned uid + old code after a stamp', as: BANNED, expect: 'deny', setup: async (f) => { await stampedAfterInvite(f); await deleteDoc(doc(f, `circles/${C1}/bans/${BANNED}`)); }, run: (f) => join(f, BANNED) },
  { id: 'REV-23 existing member still writes after a stamp (stamp only gates joins)', as: MEMBER, expect: 'allow', setup: stampedAfterInvite, run: (f) => newEntry(f) },
  { id: 'REV-24 existing member re-creates own mirror after a stamp', as: MEMBER, expect: 'allow', setup: async (f) => { await stampedAfterInvite(f); await deleteDoc(doc(f, `users/${MEMBER}/memberships/${C1}`)); }, run: (f) => setDoc(doc(f, `users/${MEMBER}/memberships/${C1}`), { circleId: C1, name: 'Smith family', role: 'member' }) },
  { id: 'REV-25 owner creates a new invite after a stamp', as: OWNER, expect: 'allow', setup: stampedAfterInvite, run: (f) => newInvite(f, NEWCODE) },
  { id: 'REV-26 self-leave still needs no ban and no stamp', as: MEMBER2, expect: 'allow', run: (f) => deleteDoc(doc(f, `circles/${C1}/members/${MEMBER2}`)) },
  { id: 'REV-27 tombstone cleanup removal still needs no ban and no stamp', as: OWNER, expect: 'allow', setup: tombstoned, run: (f) => deleteDoc(doc(f, `circles/${C1}/members/${MEMBER2}`)) },
  { id: 'REV-28 stamp in c2 does not revoke c1 codes', as: MALLORY, expect: 'allow', setup: (f) => updateDoc(doc(f, `circles/${C2}`), { invitesValidAfter: ts() }), run: (f) => join(f, MALLORY) },

  // ======================= N9: invite get =======================
  { id: 'N9-01 signed-in holder gets a valid invite (boundary)', as: MALLORY, expect: 'allow', run: (f) => getDoc(doc(f, `invites/${INVITE}`)) },
  { id: 'N9-02 get an invite of a tombstoned circle', as: MALLORY, expect: 'deny', setup: tombstoned, run: (f) => getDoc(doc(f, `invites/${INVITE}`)) },
  { id: 'N9-03 owner gets an invite of own tombstoned circle', as: OWNER, expect: 'deny', setup: tombstoned, run: (f) => getDoc(doc(f, `invites/${INVITE}`)) },
  { id: 'N9-04 get an expired invite', as: MALLORY, expect: 'deny', run: (f) => getDoc(doc(f, `invites/${INVITE_EXPIRED}`)) },
  { id: 'N9-05 get a revoked invite (created before the stamp)', as: NEWUID, expect: 'deny', setup: stampedAfterInvite, run: (f) => getDoc(doc(f, `invites/${INVITE}`)) },
  { id: 'N9-06 get an invite created after the stamp (boundary)', as: MALLORY, expect: 'allow', setup: stampedBeforeInvite, run: (f) => getDoc(doc(f, `invites/${INVITE}`)) },
  { id: 'N9-07 get an invite whose circle doc does not exist', as: MALLORY, expect: 'deny', setup: ghostInvite, run: (f) => getDoc(doc(f, 'invites/GHQSTCQDE2')) },
  { id: 'N9-08 get an invite of a demo circle', as: MALLORY, expect: 'deny', setup: demoInvite, run: (f) => getDoc(doc(f, `invites/${DEMO_INVITE}`)) },
  { id: 'N9-09 unauthenticated get of a valid invite', as: null, expect: 'deny', run: (f) => getDoc(doc(f, `invites/${INVITE}`)) },
  { id: 'N9-10 get a missing code (no doc)', as: MALLORY, expect: 'deny', run: (f) => getDoc(doc(f, 'invites/ZZZZZZZZZZ')) },
  { id: 'N9-11 creator still deletes an expired invite', as: OWNER, expect: 'allow', run: (f) => deleteDoc(doc(f, `invites/${INVITE_EXPIRED}`)) },
  { id: 'N9-12 creator still deletes a revoked invite', as: OWNER, expect: 'allow', setup: stampedAfterInvite, run: (f) => deleteDoc(doc(f, `invites/${INVITE}`)) },
  { id: 'N9-13 list invites stays denied', as: OWNER, expect: 'deny', run: (f) => getDocs(collection(f, 'invites')) },

  // ======================= N6: demo circles =======================
  { id: 'N6-01 RP-2a: demo owner creates an invite for the demo circle', as: DEMO, expect: 'deny', run: (f) => newInvite(f, 'QWERTYUPAS', { circleId: C3, circleName: 'Demo -- Grandpa Joe (fictional)', createdBy: DEMO }) },
  { id: 'N6-02 owner creates an invite for a real circle (boundary)', as: OWNER, expect: 'allow', run: (f) => newInvite(f, 'QWERTYUPAS') },
  { id: 'N6-03 RP-2b: join a demo circle with a planted invite', as: MALLORY, expect: 'deny', setup: demoInvite, run: (f) => join(f, MALLORY, { code: DEMO_INVITE, cid: C3, name: 'Demo -- Grandpa Joe (fictional)' }) },
  { id: 'N6-04 join a demo circle, member doc only', as: MALLORY, expect: 'deny', setup: demoInvite, run: (f) => setDoc(doc(f, `circles/${C3}/members/${MALLORY}`), { role: 'member', displayName: 'M', joinedAt: SV(), inviteCode: DEMO_INVITE }) },
  { id: 'N6-05 creator seeds a persona entry (boundary, guide 5.2 F5)', as: DEMO, expect: 'allow', run: (f) => seedEntry(f, DEMO) },
  { id: 'N6-06 RP-2c: non-creator member of a demo circle seeds with a persona name', as: MALLORY, expect: 'deny', setup: async (f) => { await demoInvite(f); await demoHasMember(f); }, run: (f) => seedEntry(f, MALLORY, { authorName: 'Judge' }) },
  { id: 'N6-07 non-creator member of a demo circle seeds with own name', as: MALLORY, expect: 'deny', setup: async (f) => { await demoInvite(f); await demoHasMember(f); }, run: (f) => seedEntry(f, MALLORY, { authorName: 'Mallory' }) },
  { id: 'N6-08 non-creator member of a demo circle, normal entry with own name (boundary)', as: MALLORY, expect: 'allow', setup: async (f) => { await demoInvite(f); await demoHasMember(f); }, run: (f) => newEntry(f, { authorName: 'Mallory', source: 'cloud' }, MALLORY, C3) },
  { id: 'N6-09 non-creator member of a demo circle, normal entry with the creator name', as: MALLORY, expect: 'deny', setup: async (f) => { await demoInvite(f); await demoHasMember(f); }, run: (f) => newEntry(f, { authorName: 'Judge', source: 'cloud' }, MALLORY, C3) },
  { id: 'N6-10 non-creator with role owner in a demo circle seeds', as: MALLORY, expect: 'deny', setup: demoHasSecondOwner, run: (f) => seedEntry(f, MALLORY) },
  { id: 'N6-11 creator binding only: creator with a member-role doc still seeds own demo circle (no other members possible)', as: DEMO, expect: 'allow', setup: (f) => setDoc(doc(f, `circles/${C3}/members/${DEMO}`), { role: 'member', displayName: 'Judge', joinedAt: ts(), inviteCode: DEMO_INVITE }), run: (f) => seedEntry(f, DEMO) },
  { id: 'N6-12 creator seeds in a tombstoned demo circle', as: DEMO, expect: 'deny', setup: (f) => updateDoc(doc(f, `circles/${C3}`), { deleted: true, deletedAt: ts(), name: '', recipientAlias: '' }), run: (f) => seedEntry(f, DEMO) },
  { id: 'N6-13 owner/creator of a real circle seeds', as: OWNER, expect: 'deny', run: (f) => newEntry(f, { source: 'seed', authorName: 'Aunt Rosa' }, OWNER) },
  { id: 'N6-14 RP-2d: any user creates a demo:true circle (accepted: single-user now)', as: MALLORY, expect: 'allow', run: (f) => { const b = writeBatch(f); b.set(doc(f, 'circles/cdemo'), { name: 'Demo -- Grandpa Joe (fictional)', recipientAlias: 'Grandpa Joe', createdBy: MALLORY, createdAt: SV(), demo: true, schemaVersion: 1 }); b.set(doc(f, `circles/cdemo/members/${MALLORY}`), { role: 'owner', displayName: 'Mallory', joinedAt: SV() }); return b.commit(); } },
  { id: 'N6-15 owner stamps a demo circle (harmless; no invites exist)', as: DEMO, expect: 'allow', run: (f) => stamp(f, SV(), C3) },

  // ======================= L2 residual: duplicate displayName (accepted, UI-bound) =======================
  { id: 'L2-10 RP-3a: joiner picks the owner displayName (accepted; UI attributes by uid + role)', as: MALLORY, expect: 'allow', run: (f) => join(f, MALLORY, { displayName: 'Alice' }) },
  { id: 'L2-11 RP-3b: that joiner writes as "Alice" with own authorUid (accepted)', as: MALLORY, expect: 'allow', setup: (f) => setDoc(doc(f, `circles/${C1}/members/${MALLORY}`), { role: 'member', displayName: 'Alice', joinedAt: ts(), inviteCode: INVITE }), run: (f) => newEntry(f, { authorName: 'Alice' }, MALLORY) },
  { id: 'L2-12 that joiner sets authorUid to the owner uid', as: MALLORY, expect: 'deny', setup: (f) => setDoc(doc(f, `circles/${C1}/members/${MALLORY}`), { role: 'member', displayName: 'Alice', joinedAt: ts(), inviteCode: INVITE }), run: (f) => newEntry(f, { authorName: 'Alice', authorUid: OWNER }, MALLORY) },
  { id: 'L2-13 joiner takes role owner (the badge the UI shows)', as: MALLORY, expect: 'deny', run: (f) => setDoc(doc(f, `circles/${C1}/members/${MALLORY}`), { role: 'owner', displayName: 'Alice', joinedAt: SV(), inviteCode: INVITE }) },
  { id: 'L2-14 member renames own displayName later', as: MEMBER, expect: 'deny', run: (f) => updateDoc(doc(f, `circles/${C1}/members/${MEMBER}`), { displayName: 'Alice' }) },
];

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

const ids = new Set(CASES.map((c) => c.id.split(' ')[0]));
if (ids.size !== CASES.length) throw new Error('duplicate retest case id');

describe('RULES retest (REVIEW-P1-RETEST M7, N6, N9, L2)', () => {
  for (const c of CASES) {
    it(`${c.id} -> ${c.expect.toUpperCase()}`, async () => {
      if (c.setup) await admin(env, c.setup);
      const p = c.run(db(env, c.as));
      await (c.expect === 'allow' ? assertSucceeds(p) : assertFails(p));
    });
  }
});

// Multi-step, multi-actor flows in the exact order of docs/CLIENT_WRITE_CONTRACT.md section 5.
describe('RULES retest flows', () => {
  it('FLOW-10 RP-1a..1c: remove + ban + stamp; same uid, new uid and stranger all denied with the old code; new code works', async () => {
    const owner = db(env, OWNER);
    await assertSucceeds(removeBatch(owner, MEMBER2));
    // RP-1a same uid
    await assertFails(join(db(env, MEMBER2), MEMBER2));
    // RP-1b new anonymous uid, same still-unexpired code
    const fresh = db(env, NEWUID);
    await assertFails(getDoc(doc(fresh, `invites/${INVITE}`))); // N9: revoked code is not even readable
    await assertFails(join(fresh, NEWUID));
    // RP-1c therefore no entry list
    await assertFails(getDocs(collection(fresh, `circles/${C1}/entries`)));
    // anyone else holding the old code is also stopped
    await assertFails(join(db(env, MALLORY), MALLORY));
    // owner shares a NEW code with the people they still want: works
    await assertSucceeds(newInvite(owner, NEWCODE));
    await assertSucceeds(getDoc(doc(db(env, MALLORY), `invites/${NEWCODE}`)));
    await assertSucceeds(join(db(env, MALLORY), MALLORY, { code: NEWCODE }));
    await assertSucceeds(getDocs(collection(db(env, MALLORY), `circles/${C1}/entries`)));
  });

  it('FLOW-11 invite created in the same batch as the stamp is revoked (createdAt == stamp)', async () => {
    const owner = db(env, OWNER);
    const b = writeBatch(owner);
    b.update(doc(owner, `circles/${C1}`), { invitesValidAfter: SV() });
    b.set(doc(owner, `invites/${NEWCODE}`), { circleId: C1, circleName: 'Smith family', createdBy: OWNER, createdAt: SV(), expiresAt: ts(6 * DAY) });
    await assertSucceeds(b.commit());
    await assertFails(join(db(env, MALLORY), MALLORY, { code: NEWCODE }));
    // a code made in a later request works
    await assertSucceeds(newInvite(owner, 'QWERTYUPAS'));
    await assertSucceeds(join(db(env, MALLORY), MALLORY, { code: 'QWERTYUPAS' }));
  });

  it('FLOW-12 two removals in two batches, each re-stamps; stamp value is server time', async () => {
    const owner = db(env, OWNER);
    await assertSucceeds(removeBatch(owner, MEMBER2));
    await assertSucceeds(removeBatch(owner, MEMBER));
    const c = await assertSucceeds(getDoc(doc(owner, `circles/${C1}`)));
    const v = c.data()?.invitesValidAfter;
    expect(v?.toMillis?.()).toBeGreaterThan(Date.now() - 5 * MIN);
    expect(v?.toMillis?.()).toBeLessThan(Date.now() + 5 * MIN);
  });

  it('FLOW-13 "revoke all codes" alone (no removal): old code denied, existing members unaffected', async () => {
    const owner = db(env, OWNER);
    await assertSucceeds(stamp(owner)); // "Revoke all codes" button, no removal
    await assertFails(join(db(env, MALLORY), MALLORY));
    await assertSucceeds(newEntry(db(env, MEMBER))); // existing members unaffected
  });

  it('FLOW-14 demo circle stays single-user: creator seeds 6 entries in one batch (contract section 11)', async () => {
    const f = db(env, DEMO);
    const b = writeBatch(f);
    for (let i = 0; i < 6; i++)
      b.set(doc(f, `circles/${C3}/entries/s${i}`), {
        ...entryDoc(DEMO),
        authorName: ['Maya', 'Leo', 'Aunt Rosa'][i % 3],
        source: 'seed',
        modelVersion: '',
        occurredAt: ts(-(i + 1) * HOUR),
        createdAt: SV(),
      });
    await assertSucceeds(b.commit());
    await assertFails(newInvite(f, 'QWERTYUPAS', { circleId: C3, circleName: 'Demo -- Grandpa Joe (fictional)', createdBy: DEMO }));
  });
});
