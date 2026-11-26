// Guide 15.2 edge cases + 14.1 RULES-JOIN-* / RULES-VALID-* + 14.2 ATTACK-2/3/6 (emulator versions).
// Invalid types, extra fields, oversize strings, list size limits, client timestamps, ownership
// transfer on update, expired invite, wrong-circle invite, role escalation, delete by non-author.
// Most deny cases have a matching boundary ALLOW case so a test cannot pass for the wrong reason.
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import { assertFails, assertSucceeds, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import {
  collection,
  collectionGroup,
  deleteDoc,
  deleteField,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  type Firestore,
} from 'firebase/firestore';
import {
  C1,
  C2,
  DAY,
  HOUR,
  INVITE,
  INVITE_C2,
  INVITE_EXPIRED,
  MEMBER,
  MEMBER2,
  MIN,
  NONMEMBER,
  OTHER,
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
const s = (n: number) => 'x'.repeat(n);
const arr = (n: number) => Array.from({ length: n }, (_, i) => `item ${i + 1}`);
const items = (n: number) => Array.from({ length: n }, () => ({ kind: 'note', text: 'x', value: '' }));

// ---------- writers ----------
const newUser = (f: Firestore, uid: string, data: object) => setDoc(doc(f, `users/${uid}`), data);
const newEntry = (f: Firestore, data: object) => setDoc(doc(f, `circles/${C1}/entries/n1`), data);
const entry = (over: object = {}, uid = MEMBER) => ({ ...entryDoc(uid), createdAt: SV(), ...over });
const entryWithout = (key: string) => {
  const e: Record<string, unknown> = entry();
  delete e[key];
  return e;
};
const newHandoff = (f: Firestore, over: object = {}, uid = MEMBER) =>
  setDoc(doc(f, `circles/${C1}/handoffs/n1`), { ...handoffDoc(uid), createdAt: SV(), ...over });
const newDigest = (f: Firestore, over: object = {}, uid = MEMBER) =>
  setDoc(doc(f, `circles/${C1}/digests/n1`), { ...digestDoc(uid), createdAt: SV(), ...over });
const newInvite = (f: Firestore, code: string, over: object = {}) =>
  setDoc(doc(f, `invites/${code}`), {
    circleId: C1,
    circleName: 'Smith family',
    createdBy: OWNER,
    createdAt: SV(),
    expiresAt: ts(6 * DAY),
    ...over,
  });
const join = (f: Firestore, uid: string, over: object = {}, cid = C1) =>
  setDoc(doc(f, `circles/${cid}/members/${uid}`), {
    role: 'member',
    displayName: 'Carol',
    joinedAt: SV(),
    inviteCode: INVITE,
    ...over,
  });
const createCircle = (
  f: Firestore,
  uid: string,
  o: { cid?: string; circle?: object; member?: object | null; mirror?: object | null; createdBy?: string } = {},
) => {
  const cid = o.cid ?? 'cnew';
  const b = writeBatch(f);
  const circle: Record<string, unknown> = { ...circleDoc(o.createdBy ?? uid), createdAt: SV(), ...(o.circle ?? {}) };
  b.set(doc(f, `circles/${cid}`), circle);
  if (o.member !== null)
    b.set(doc(f, `circles/${cid}/members/${uid}`), {
      role: 'owner',
      displayName: 'Carol',
      joinedAt: SV(),
      ...(o.member ?? {}),
    });
  if (o.mirror !== null)
    b.set(doc(f, `users/${uid}/memberships/${cid}`), {
      circleId: cid,
      name: circle.name, // L4: mirror name must equal the circle name
      role: 'owner',
      ...(o.mirror ?? {}),
    });
  return b.commit();
};

const removeAndBan = (f: Firestore, who: string, cid = C1, by = OWNER) => {
  const b = writeBatch(f);
  b.delete(doc(f, `circles/${cid}/members/${who}`));
  b.set(doc(f, `circles/${cid}/bans/${who}`), { bannedBy: by, createdAt: SV() });
  b.update(doc(f, `circles/${cid}`), { invitesValidAfter: SV() }); // M7 retest: revoke old codes
  return b.commit();
};

const CASES: Case[] = [
  // ======================= users =======================
  { id: 'USERS-01 create own with valid fields', as: NONMEMBER, expect: 'allow', run: (f) => newUser(f, NONMEMBER, { displayName: 'Carol', createdAt: SV() }) },
  { id: 'USERS-02 create own with activeCircleId', as: NONMEMBER, expect: 'allow', run: (f) => newUser(f, NONMEMBER, { displayName: 'Carol', createdAt: SV(), activeCircleId: s(40) }) },
  { id: 'USERS-03 create another user doc', as: NONMEMBER, expect: 'deny', run: (f) => newUser(f, 'zed', { displayName: 'Zed', createdAt: SV() }) },
  { id: 'USERS-04 unauthenticated create', as: null, expect: 'deny', run: (f) => newUser(f, 'anon-uid', { displayName: 'A', createdAt: SV() }) },
  { id: 'USERS-05 extra field (role)', as: NONMEMBER, expect: 'deny', run: (f) => newUser(f, NONMEMBER, { displayName: 'Carol', createdAt: SV(), role: 'owner' }) },
  { id: 'USERS-06 displayName 41 chars', as: NONMEMBER, expect: 'deny', run: (f) => newUser(f, NONMEMBER, { displayName: s(41), createdAt: SV() }) },
  { id: 'USERS-07 displayName 40 chars (boundary)', as: NONMEMBER, expect: 'allow', run: (f) => newUser(f, NONMEMBER, { displayName: s(40), createdAt: SV() }) },
  { id: 'USERS-08 displayName empty', as: NONMEMBER, expect: 'deny', run: (f) => newUser(f, NONMEMBER, { displayName: '', createdAt: SV() }) },
  { id: 'USERS-09 displayName wrong type', as: NONMEMBER, expect: 'deny', run: (f) => newUser(f, NONMEMBER, { displayName: 42, createdAt: SV() }) },
  { id: 'USERS-10 client createdAt', as: NONMEMBER, expect: 'deny', run: (f) => newUser(f, NONMEMBER, { displayName: 'Carol', createdAt: ts() }) },
  { id: 'USERS-11 missing createdAt', as: NONMEMBER, expect: 'deny', run: (f) => newUser(f, NONMEMBER, { displayName: 'Carol' }) },
  { id: 'USERS-12 activeCircleId 41 chars', as: NONMEMBER, expect: 'deny', run: (f) => newUser(f, NONMEMBER, { displayName: 'Carol', createdAt: SV(), activeCircleId: s(41) }) },
  { id: 'USERS-13 activeCircleId wrong type', as: NONMEMBER, expect: 'deny', run: (f) => newUser(f, NONMEMBER, { displayName: 'Carol', createdAt: SV(), activeCircleId: 7 }) },
  { id: 'USERS-14 update own displayName + activeCircleId', as: OWNER, expect: 'allow', run: (f) => updateDoc(doc(f, `users/${OWNER}`), { displayName: 'Al', activeCircleId: 'c9' }) },
  { id: 'USERS-15 update own: remove activeCircleId', as: OWNER, expect: 'allow', run: (f) => updateDoc(doc(f, `users/${OWNER}`), { activeCircleId: deleteField() }) },
  { id: 'USERS-16 update own: add extra field', as: OWNER, expect: 'deny', run: (f) => updateDoc(doc(f, `users/${OWNER}`), { isAdmin: true }) },
  { id: 'USERS-17 update own: change createdAt', as: OWNER, expect: 'deny', run: (f) => updateDoc(doc(f, `users/${OWNER}`), { createdAt: ts(-DAY) }) },
  { id: 'USERS-18 update own: oversize displayName', as: OWNER, expect: 'deny', run: (f) => updateDoc(doc(f, `users/${OWNER}`), { displayName: s(41) }) },
  { id: 'USERS-19 update another user', as: MEMBER, expect: 'deny', run: (f) => updateDoc(doc(f, `users/${OWNER}`), { displayName: 'Hacked' }) },

  // ======================= memberships =======================
  { id: 'MEMB-01 mirror role must equal member role (escalation)', as: MEMBER, expect: 'deny', setup: (f) => deleteDoc(doc(f, `users/${MEMBER}/memberships/${C1}`)), run: (f) => setDoc(doc(f, `users/${MEMBER}/memberships/${C1}`), { circleId: C1, name: 'Smith family', role: 'owner' }) },
  { id: 'MEMB-02 mirror with matching role', as: MEMBER, expect: 'allow', setup: (f) => deleteDoc(doc(f, `users/${MEMBER}/memberships/${C1}`)), run: (f) => setDoc(doc(f, `users/${MEMBER}/memberships/${C1}`), { circleId: C1, name: 'Smith family', role: 'member' }) },
  { id: 'MEMB-03 mirror for a circle without member doc', as: NONMEMBER, expect: 'deny', run: (f) => setDoc(doc(f, `users/${NONMEMBER}/memberships/${C1}`), { circleId: C1, name: 'Smith family', role: 'member' }) },
  { id: 'MEMB-04 mirror circleId != doc id', as: MEMBER, expect: 'deny', setup: (f) => deleteDoc(doc(f, `users/${MEMBER}/memberships/${C1}`)), run: (f) => setDoc(doc(f, `users/${MEMBER}/memberships/${C1}`), { circleId: C2, name: 'Smith family', role: 'member' }) },
  { id: 'MEMB-05 mirror extra field', as: MEMBER, expect: 'deny', setup: (f) => deleteDoc(doc(f, `users/${MEMBER}/memberships/${C1}`)), run: (f) => setDoc(doc(f, `users/${MEMBER}/memberships/${C1}`), { circleId: C1, name: 'Smith family', role: 'member', x: 1 }) },
  { id: 'MEMB-06 mirror name 61 chars', as: MEMBER, expect: 'deny', setup: (f) => deleteDoc(doc(f, `users/${MEMBER}/memberships/${C1}`)), run: (f) => setDoc(doc(f, `users/${MEMBER}/memberships/${C1}`), { circleId: C1, name: s(61), role: 'member' }) },
  { id: 'MEMB-07 write into another user mirror', as: MEMBER, expect: 'deny', run: (f) => setDoc(doc(f, `users/${NONMEMBER}/memberships/${C1}`), { circleId: C1, name: 'Smith family', role: 'member' }) },

  // ======================= invites =======================
  { id: 'INV-01 owner creates valid invite', as: OWNER, expect: 'allow', run: (f) => newInvite(f, 'QWERTYUPAS') },
  { id: 'INV-02 code 9 chars', as: OWNER, expect: 'deny', run: (f) => newInvite(f, 'QWERTYUPA') },
  { id: 'INV-03 code 11 chars', as: OWNER, expect: 'deny', run: (f) => newInvite(f, 'QWERTYUPASD') },
  { id: 'INV-04 expiresAt beyond 7 days', as: OWNER, expect: 'deny', run: (f) => newInvite(f, 'QWERTYUPAS', { expiresAt: ts(7 * DAY + HOUR) }) },
  { id: 'INV-05 expiresAt in the past', as: OWNER, expect: 'deny', run: (f) => newInvite(f, 'QWERTYUPAS', { expiresAt: ts(-MIN) }) },
  { id: 'INV-06 expiresAt wrong type', as: OWNER, expect: 'deny', run: (f) => newInvite(f, 'QWERTYUPAS', { expiresAt: 'next week' }) },
  { id: 'INV-07 client createdAt', as: OWNER, expect: 'deny', run: (f) => newInvite(f, 'QWERTYUPAS', { createdAt: ts() }) },
  { id: 'INV-08 createdBy someone else', as: OWNER, expect: 'deny', run: (f) => newInvite(f, 'QWERTYUPAS', { createdBy: MEMBER }) },
  { id: 'INV-09 extra field', as: OWNER, expect: 'deny', run: (f) => newInvite(f, 'QWERTYUPAS', { role: 'owner' }) },
  { id: 'INV-10 member (not owner) creates invite', as: MEMBER, expect: 'deny', run: (f) => newInvite(f, 'QWERTYUPAS', { createdBy: MEMBER }) },
  { id: 'INV-11 owner of c2 creates invite for c1', as: OTHER, expect: 'deny', run: (f) => newInvite(f, 'QWERTYUPAS', { createdBy: OTHER }) },
  { id: 'INV-12 overwrite existing invite (update)', as: OWNER, expect: 'deny', run: (f) => newInvite(f, INVITE) },
  { id: 'INV-13 non-creator deletes invite', as: MEMBER, expect: 'deny', run: (f) => deleteDoc(doc(f, `invites/${INVITE}`)) },
  { id: 'INV-14 list invites (ATTACK-1)', as: NONMEMBER, expect: 'deny', run: (f) => getDocs(collection(f, 'invites')) },

  // ======================= circles =======================
  { id: 'CIRC-01 create circle batch (8.4)', as: NONMEMBER, expect: 'allow', run: (f) => createCircle(f, NONMEMBER) },
  { id: 'CIRC-02 circle without owner member doc', as: NONMEMBER, expect: 'deny', run: (f) => createCircle(f, NONMEMBER, { member: null, mirror: null }) },
  { id: 'CIRC-03 createdBy another uid', as: NONMEMBER, expect: 'deny', run: (f) => createCircle(f, NONMEMBER, { createdBy: OWNER }) },
  { id: 'CIRC-04 extra field', as: NONMEMBER, expect: 'deny', run: (f) => createCircle(f, NONMEMBER, { circle: { plan: 'pro' } }) },
  { id: 'CIRC-05 name 61 chars', as: NONMEMBER, expect: 'deny', run: (f) => createCircle(f, NONMEMBER, { circle: { name: s(61) } }) },
  { id: 'CIRC-06 name 60 chars (boundary)', as: NONMEMBER, expect: 'allow', run: (f) => createCircle(f, NONMEMBER, { circle: { name: s(60) } }) },
  { id: 'CIRC-07 recipientAlias 31 chars', as: NONMEMBER, expect: 'deny', run: (f) => createCircle(f, NONMEMBER, { circle: { recipientAlias: s(31) } }) },
  { id: 'CIRC-08 recipientAlias empty', as: NONMEMBER, expect: 'deny', run: (f) => createCircle(f, NONMEMBER, { circle: { recipientAlias: '' } }) },
  { id: 'CIRC-09 demo wrong type', as: NONMEMBER, expect: 'deny', run: (f) => createCircle(f, NONMEMBER, { circle: { demo: 'yes' } }) },
  { id: 'CIRC-10 schemaVersion 2', as: NONMEMBER, expect: 'deny', run: (f) => createCircle(f, NONMEMBER, { circle: { schemaVersion: 2 } }) },
  { id: 'CIRC-11 client createdAt', as: NONMEMBER, expect: 'deny', run: (f) => createCircle(f, NONMEMBER, { circle: { createdAt: ts() } }) },
  { id: 'CIRC-12 owner member doc with client joinedAt', as: NONMEMBER, expect: 'deny', run: (f) => createCircle(f, NONMEMBER, { member: { joinedAt: ts() } }) },
  { id: 'CIRC-13 owner member doc with extra inviteCode', as: NONMEMBER, expect: 'deny', run: (f) => createCircle(f, NONMEMBER, { member: { inviteCode: INVITE } }) },
  { id: 'CIRC-14 mirror role mismatch in create batch', as: NONMEMBER, expect: 'deny', run: (f) => createCircle(f, NONMEMBER, { mirror: { role: 'member' } }) },
  { id: 'CIRC-15 owner updates createdBy (ownership transfer)', as: OWNER, expect: 'deny', run: (f) => updateDoc(doc(f, `circles/${C1}`), { createdBy: MEMBER }) },
  { id: 'CIRC-16 owner updates demo flag', as: OWNER, expect: 'deny', run: (f) => updateDoc(doc(f, `circles/${C1}`), { demo: true }) },
  { id: 'CIRC-17 owner adds extra field', as: OWNER, expect: 'deny', run: (f) => updateDoc(doc(f, `circles/${C1}`), { x: 1 }) },
  { id: 'CIRC-18 owner updates alias (boundary 30)', as: OWNER, expect: 'allow', run: (f) => updateDoc(doc(f, `circles/${C1}`), { recipientAlias: s(30) }) },
  { id: 'CIRC-19 owner updates name 61 chars', as: OWNER, expect: 'deny', run: (f) => updateDoc(doc(f, `circles/${C1}`), { name: s(61) }) },
  { id: 'CIRC-20 member renames circle', as: MEMBER, expect: 'deny', run: (f) => updateDoc(doc(f, `circles/${C1}`), { name: 'Mine now' }) },
  { id: 'CIRC-21 overwrite existing circle id via create batch', as: NONMEMBER, expect: 'deny', run: (f) => createCircle(f, NONMEMBER, { cid: C1 }) },

  // ======================= members: join / role escalation =======================
  { id: 'JOIN-01 join batch with valid invite (8.4)', as: NONMEMBER, expect: 'allow', run: (f) => { const b = writeBatch(f); b.set(doc(f, `circles/${C1}/members/${NONMEMBER}`), { role: 'member', displayName: 'Carol', joinedAt: SV(), inviteCode: INVITE }); b.set(doc(f, `users/${NONMEMBER}/memberships/${C1}`), { circleId: C1, name: 'Smith family', role: 'member' }); return b.commit(); } },
  { id: 'JOIN-02 expired invite', as: NONMEMBER, expect: 'deny', run: (f) => join(f, NONMEMBER, { inviteCode: INVITE_EXPIRED }) },
  { id: 'JOIN-03 wrong-circle invite (c2 code into c1)', as: NONMEMBER, expect: 'deny', run: (f) => join(f, NONMEMBER, { inviteCode: INVITE_C2 }) },
  { id: 'JOIN-04 non-existent invite (ATTACK-3 fake code)', as: NONMEMBER, expect: 'deny', run: (f) => join(f, NONMEMBER, { inviteCode: 'FAKEFAKE00' }) },
  { id: 'JOIN-05 no inviteCode', as: NONMEMBER, expect: 'deny', run: (f) => setDoc(doc(f, `circles/${C1}/members/${NONMEMBER}`), { role: 'member', displayName: 'Carol', joinedAt: SV() }) },
  { id: 'JOIN-06 inviteCode wrong type', as: NONMEMBER, expect: 'deny', run: (f) => join(f, NONMEMBER, { inviteCode: 12345 }) },
  { id: 'JOIN-07 role owner on existing circle (ATTACK-3)', as: NONMEMBER, expect: 'deny', run: (f) => setDoc(doc(f, `circles/${C1}/members/${NONMEMBER}`), { role: 'owner', displayName: 'Carol', joinedAt: SV() }) },
  { id: 'JOIN-08 role owner with valid invite', as: NONMEMBER, expect: 'deny', run: (f) => join(f, NONMEMBER, { role: 'owner' }) },
  { id: 'JOIN-09 role admin (unknown role)', as: NONMEMBER, expect: 'deny', run: (f) => join(f, NONMEMBER, { role: 'admin' }) },
  { id: 'JOIN-10 member doc for another uid', as: NONMEMBER, expect: 'deny', run: (f) => join(f, 'zed') },
  { id: 'JOIN-11 owner adds someone else directly', as: OWNER, expect: 'deny', run: (f) => join(f, NONMEMBER) },
  { id: 'JOIN-12 client joinedAt', as: NONMEMBER, expect: 'deny', run: (f) => join(f, NONMEMBER, { joinedAt: ts() }) },
  { id: 'JOIN-13 extra field', as: NONMEMBER, expect: 'deny', run: (f) => join(f, NONMEMBER, { isAdmin: true }) },
  { id: 'JOIN-14 displayName 41 chars', as: NONMEMBER, expect: 'deny', run: (f) => join(f, NONMEMBER, { displayName: s(41) }) },
  { id: 'JOIN-15 displayName wrong type', as: NONMEMBER, expect: 'deny', run: (f) => join(f, NONMEMBER, { displayName: ['Carol'] }) },
  { id: 'JOIN-16 member self-promotes via update', as: MEMBER, expect: 'deny', run: (f) => updateDoc(doc(f, `circles/${C1}/members/${MEMBER}`), { role: 'owner' }) },
  { id: 'JOIN-17 member overwrites own doc as owner (set)', as: MEMBER, expect: 'deny', run: (f) => setDoc(doc(f, `circles/${C1}/members/${MEMBER}`), { role: 'owner', displayName: 'Bob', joinedAt: SV() }) },
  { id: 'JOIN-18 member removes another member', as: MEMBER, expect: 'deny', run: (f) => deleteDoc(doc(f, `circles/${C1}/members/${MEMBER2}`)) },
  { id: 'JOIN-19 owner removes a member (delete + ban batch, M7)', as: OWNER, expect: 'allow', run: (f) => removeAndBan(f, MEMBER2) },
  { id: 'JOIN-20 other circle owner removes c1 member', as: OTHER, expect: 'deny', run: (f) => deleteDoc(doc(f, `circles/${C1}/members/${MEMBER2}`)) },
  { id: 'JOIN-21 owner-branch member doc for c2 (exists) by non-member', as: NONMEMBER, expect: 'deny', run: (f) => setDoc(doc(f, `circles/${C2}/members/${NONMEMBER}`), { role: 'owner', displayName: 'Carol', joinedAt: SV() }) },
  { id: 'JOIN-22 owner-branch member doc for a circle that does not exist', as: NONMEMBER, expect: 'deny', run: (f) => setDoc(doc(f, `circles/ghost/members/${NONMEMBER}`), { role: 'owner', displayName: 'Carol', joinedAt: SV() }) },
  { id: 'JOIN-23 creator who left re-adds self as owner without invite (owner branch needs !exists)', as: OWNER, expect: 'deny', setup: (f) => deleteDoc(doc(f, `circles/${C1}/members/${OWNER}`)), run: (f) => setDoc(doc(f, `circles/${C1}/members/${OWNER}`), { role: 'owner', displayName: 'Alice', joinedAt: SV() }) },
  { id: 'JOIN-24 creator who left re-joins as member with valid invite', as: OWNER, expect: 'allow', setup: (f) => deleteDoc(doc(f, `circles/${C1}/members/${OWNER}`)), run: (f) => join(f, OWNER, { displayName: 'Alice' }) },

  // ======================= entries (ATTACK-6 + validation) =======================
  { id: 'ENT-01 valid entry with rawNote 1200 (boundary)', as: MEMBER, expect: 'allow', run: (f) => newEntry(f, entry({ rawNote: s(1200) })) },
  { id: 'ENT-02 ATTACK-6 extra field role:"owner"', as: MEMBER, expect: 'deny', run: (f) => newEntry(f, entry({ role: 'owner' })) },
  { id: 'ENT-03 ATTACK-6 authorUid of another user', as: MEMBER, expect: 'deny', run: (f) => newEntry(f, entry({}, OWNER)) },
  { id: 'ENT-04 ATTACK-6 9 items', as: MEMBER, expect: 'deny', run: (f) => newEntry(f, entry({ items: items(9) })) },
  { id: 'ENT-05 8 items (boundary)', as: MEMBER, expect: 'allow', run: (f) => newEntry(f, entry({ items: items(8) })) },
  { id: 'ENT-06 ATTACK-6 rawNote 1300 chars', as: MEMBER, expect: 'deny', run: (f) => newEntry(f, entry({ rawNote: s(1300) })) },
  { id: 'ENT-07 rawNote 1201 chars', as: MEMBER, expect: 'deny', run: (f) => newEntry(f, entry({ rawNote: s(1201) })) },
  { id: 'ENT-08 ATTACK-6 client createdAt', as: MEMBER, expect: 'deny', run: (f) => newEntry(f, entry({ createdAt: ts() })) },
  { id: 'ENT-09 5 followUps', as: MEMBER, expect: 'deny', run: (f) => newEntry(f, entry({ followUps: arr(5) })) },
  { id: 'ENT-10 4 followUps (boundary)', as: MEMBER, expect: 'allow', run: (f) => newEntry(f, entry({ followUps: arr(4) })) },
  { id: 'ENT-11 items wrong type (map)', as: MEMBER, expect: 'deny', run: (f) => newEntry(f, entry({ items: { a: 1 } })) },
  { id: 'ENT-12 followUps wrong type (string)', as: MEMBER, expect: 'deny', run: (f) => newEntry(f, entry({ followUps: 'call GP' })) },
  { id: 'ENT-13 redFlag wrong type', as: MEMBER, expect: 'deny', run: (f) => newEntry(f, entry({ redFlag: 'true' })) },
  { id: 'ENT-14 edited wrong type', as: MEMBER, expect: 'deny', run: (f) => newEntry(f, entry({ edited: 0 })) },
  { id: 'ENT-15 source not in enum', as: MEMBER, expect: 'deny', run: (f) => newEntry(f, entry({ source: 'gpt' })) },
  { id: 'ENT-16 source seed in a non-demo circle (L2: seed only in demo circles)', as: MEMBER, expect: 'deny', run: (f) => newEntry(f, entry({ source: 'seed' })) },
  { id: 'ENT-17 authorName 41 chars', as: MEMBER, expect: 'deny', run: (f) => newEntry(f, entry({ authorName: s(41) })) },
  { id: 'ENT-18 authorName empty', as: MEMBER, expect: 'deny', run: (f) => newEntry(f, entry({ authorName: '' })) },
  { id: 'ENT-19 modelVersion 81 chars', as: MEMBER, expect: 'deny', run: (f) => newEntry(f, entry({ modelVersion: s(81) })) },
  { id: 'ENT-20 modelVersion empty (allowed, min 0)', as: MEMBER, expect: 'allow', run: (f) => newEntry(f, entry({ modelVersion: '' })) },
  { id: 'ENT-21 occurredAt 10 min in future', as: MEMBER, expect: 'deny', run: (f) => newEntry(f, entry({ occurredAt: ts(10 * MIN) })) },
  { id: 'ENT-22 occurredAt 9 days ago', as: MEMBER, expect: 'deny', run: (f) => newEntry(f, entry({ occurredAt: ts(-9 * DAY) })) },
  { id: 'ENT-23 occurredAt 7 days ago', as: MEMBER, expect: 'allow', run: (f) => newEntry(f, entry({ occurredAt: ts(-7 * DAY) })) },
  { id: 'ENT-24 occurredAt wrong type', as: MEMBER, expect: 'deny', run: (f) => newEntry(f, entry({ occurredAt: '2026-11-26' })) },
  { id: 'ENT-25 missing required field (source)', as: MEMBER, expect: 'deny', run: (f) => newEntry(f, entryWithout('source')) },
  { id: 'ENT-26 rawNote wrong type', as: MEMBER, expect: 'deny', run: (f) => newEntry(f, entry({ rawNote: 5 })) },
  { id: 'ENT-27 entry into another family circle (c2)', as: MEMBER, expect: 'deny', run: (f) => setDoc(doc(f, `circles/${C2}/entries/n1`), entry()) },
  { id: 'ENT-28 author edits allowed fields', as: MEMBER, expect: 'allow', run: (f) => updateDoc(doc(f, `circles/${C1}/entries/e1`), { followUps: ['Call GP'], redFlag: true, edited: true }) },
  { id: 'ENT-29 ownership transfer: author changes authorUid', as: MEMBER, expect: 'deny', run: (f) => updateDoc(doc(f, `circles/${C1}/entries/e1`), { authorUid: MEMBER2 }) },
  { id: 'ENT-30 author changes createdAt', as: MEMBER, expect: 'deny', run: (f) => updateDoc(doc(f, `circles/${C1}/entries/e1`), { createdAt: ts(-HOUR) }) },
  { id: 'ENT-31 author changes source', as: MEMBER, expect: 'deny', run: (f) => updateDoc(doc(f, `circles/${C1}/entries/e1`), { source: 'on_device' }) },
  { id: 'ENT-32 author adds rawNote on update', as: MEMBER, expect: 'deny', run: (f) => updateDoc(doc(f, `circles/${C1}/entries/e1`), { rawNote: 'later' }) },
  { id: 'ENT-33 author update to 9 items', as: MEMBER, expect: 'deny', run: (f) => updateDoc(doc(f, `circles/${C1}/entries/e1`), { items: items(9) }) },
  { id: 'ENT-34 non-author member edits entry', as: MEMBER2, expect: 'deny', run: (f) => updateDoc(doc(f, `circles/${C1}/entries/e1`), { edited: true }) },
  { id: 'ENT-35 non-author member deletes entry', as: MEMBER2, expect: 'deny', run: (f) => deleteDoc(doc(f, `circles/${C1}/entries/e1`)) },
  { id: 'ENT-36 owner deletes member entry', as: OWNER, expect: 'allow', run: (f) => deleteDoc(doc(f, `circles/${C1}/entries/e1`)) },
  { id: 'ENT-37 removed member can no longer read', as: MEMBER2, expect: 'deny', setup: (f) => deleteDoc(doc(f, `circles/${C1}/members/${MEMBER2}`)), run: (f) => getDocs(collection(f, `circles/${C1}/entries`)) },
  { id: 'ENT-38 timeline query (8.2) by member', as: MEMBER, expect: 'allow', run: (f) => getDocs(query(collection(f, `circles/${C1}/entries`), orderBy('occurredAt', 'desc'), limit(50))) },

  // ======================= handoffs =======================
  { id: 'HND-01 text 1500 chars (boundary)', as: MEMBER, expect: 'allow', run: (f) => newHandoff(f, { text: s(1500) }) },
  { id: 'HND-02 text 1501 chars', as: MEMBER, expect: 'deny', run: (f) => newHandoff(f, { text: s(1501) }) },
  { id: 'HND-03 text empty', as: MEMBER, expect: 'deny', run: (f) => newHandoff(f, { text: '' }) },
  { id: 'HND-04 extra field', as: MEMBER, expect: 'deny', run: (f) => newHandoff(f, { role: 'owner' }) },
  { id: 'HND-05 client createdAt', as: MEMBER, expect: 'deny', run: (f) => newHandoff(f, { createdAt: ts() }) },
  { id: 'HND-06 authorUid of another user', as: MEMBER, expect: 'deny', run: (f) => newHandoff(f, {}, OWNER) },
  { id: 'HND-07 source not in enum', as: MEMBER, expect: 'deny', run: (f) => newHandoff(f, { source: 'remote' }) },
  { id: 'HND-08 fromTime wrong type', as: MEMBER, expect: 'deny', run: (f) => newHandoff(f, { fromTime: 'morning' }) },
  { id: 'HND-09 modelVersion 81 chars', as: MEMBER, expect: 'deny', run: (f) => newHandoff(f, { modelVersion: s(81) }) },
  { id: 'HND-10 non-author member deletes', as: MEMBER2, expect: 'deny', run: (f) => deleteDoc(doc(f, `circles/${C1}/handoffs/h1`)) },
  { id: 'HND-11 owner deletes member handoff', as: OWNER, expect: 'allow', run: (f) => deleteDoc(doc(f, `circles/${C1}/handoffs/h1`)) },
  { id: 'HND-12 author update denied (immutable)', as: MEMBER, expect: 'deny', run: (f) => updateDoc(doc(f, `circles/${C1}/handoffs/h1`), { authorUid: MEMBER2 }) },

  // ======================= digests =======================
  { id: 'DIG-01 summary 600 / 5 patterns / 8 questions (boundary)', as: MEMBER, expect: 'allow', run: (f) => newDigest(f, { summary: s(600), patterns: arr(5), doctorQuestions: arr(8) }) },
  { id: 'DIG-02 summary 601 chars', as: MEMBER, expect: 'deny', run: (f) => newDigest(f, { summary: s(601) }) },
  { id: 'DIG-03 6 patterns', as: MEMBER, expect: 'deny', run: (f) => newDigest(f, { patterns: arr(6) }) },
  { id: 'DIG-04 9 doctorQuestions', as: MEMBER, expect: 'deny', run: (f) => newDigest(f, { doctorQuestions: arr(9) }) },
  { id: 'DIG-05 patterns wrong type (string)', as: MEMBER, expect: 'deny', run: (f) => newDigest(f, { patterns: 'abc' }) },
  { id: 'DIG-06 partial wrong type', as: MEMBER, expect: 'deny', run: (f) => newDigest(f, { partial: 'no' }) },
  { id: 'DIG-07 extra field', as: MEMBER, expect: 'deny', run: (f) => newDigest(f, { advice: 'double the dose' }) },
  { id: 'DIG-08 client createdAt', as: MEMBER, expect: 'deny', run: (f) => newDigest(f, { createdAt: ts() }) },
  { id: 'DIG-09 authorUid of another user', as: MEMBER, expect: 'deny', run: (f) => newDigest(f, {}, OWNER) },
  { id: 'DIG-10 weekStart wrong type', as: MEMBER, expect: 'deny', run: (f) => newDigest(f, { weekStart: 'monday' }) },
  { id: 'DIG-11 source not in enum', as: MEMBER, expect: 'deny', run: (f) => newDigest(f, { source: 'gpt' }) },
  { id: 'DIG-12 non-author member deletes', as: MEMBER2, expect: 'deny', run: (f) => deleteDoc(doc(f, `circles/${C1}/digests/d1`)) },
  { id: 'DIG-13 owner deletes member digest', as: OWNER, expect: 'allow', run: (f) => deleteDoc(doc(f, `circles/${C1}/digests/d1`)) },

  // ======================= cross-family / collection group / catch-all =======================
  { id: 'X-01 ATTACK-2 collection-group entries', as: MEMBER, expect: 'deny', run: (f) => getDocs(collectionGroup(f, 'entries')) },
  { id: 'X-02 ATTACK-2 collection-group members', as: MEMBER, expect: 'deny', run: (f) => getDocs(collectionGroup(f, 'members')) },
  { id: 'X-03 ATTACK-1 other family reads c1 entries', as: OTHER, expect: 'deny', run: (f) => getDocs(collection(f, `circles/${C1}/entries`)) },
  { id: 'X-04 ATTACK-1 other family reads c1 members', as: OTHER, expect: 'deny', run: (f) => getDocs(collection(f, `circles/${C1}/members`)) },
  { id: 'X-05 c1 member reads c2 entries', as: MEMBER, expect: 'deny', run: (f) => getDocs(collection(f, `circles/${C2}/entries`)) },
  { id: 'X-06 unknown top-level collection read', as: OWNER, expect: 'deny', run: (f) => getDocs(collection(f, 'admin')) },
  { id: 'X-07 unknown top-level collection write', as: OWNER, expect: 'deny', run: (f) => setDoc(doc(f, 'admin/x'), { a: 1 }) },
  { id: 'X-08 unknown circle subcollection write', as: OWNER, expect: 'deny', run: (f) => setDoc(doc(f, `circles/${C1}/secrets/x`), { a: 1 }) },
  { id: 'X-09 owner hard-deletes circle (M8: denied, use tombstone)', as: OWNER, expect: 'deny', run: (f) => deleteDoc(doc(f, `circles/${C1}`)) },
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
if (ids.size !== CASES.length) throw new Error('duplicate edge-case id');

describe('RULES edge cases (15.2, 14.1, 14.2)', () => {
  for (const c of CASES) {
    it(`${c.id} -> ${c.expect.toUpperCase()}`, async () => {
      if (c.setup) await admin(env, c.setup);
      const p = c.run(db(env, c.as));
      await (c.expect === 'allow' ? assertSucceeds(p) : assertFails(p));
    });
  }
});
