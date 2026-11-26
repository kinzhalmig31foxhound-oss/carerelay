// Security review P1 fixes (docs/security/REVIEW-P1.md): M7 bans, M8 tombstone delete,
// L1 list element checks, L2 authorName binding, L3 invite alphabet, L4 mirror name, L5 handoff window,
// plus batch-size checks for the document-access-call limits (10 per op / 20 per batch).
// Every deny case has a matching boundary ALLOW case so a test cannot pass for the wrong reason.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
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
  BANNED,
  C1,
  C2,
  C3,
  DAY,
  DEMO,
  HOUR,
  INVITE,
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
const s = (n: number, ch = 'x') => ch.repeat(n);
const URDU = 'ک'; // Arabic-script letter KEHEH: 1 UTF-16 unit, 2 UTF-8 bytes
const EMOJI = '\u{1F600}'; // 2 UTF-16 units (surrogate pair), 1 code point, 4 UTF-8 bytes
const item = (over: object = {}) => ({ kind: 'note', text: 'x', value: '', ...over });
const itemsWith = (n: number, badIndex: number, bad: unknown) =>
  Array.from({ length: n }, (_, i) => (i === badIndex ? bad : item()));
const strsWith = (n: number, badIndex: number, bad: unknown) =>
  Array.from({ length: n }, (_, i) => (i === badIndex ? bad : `line ${i + 1}`));

// ---------- writers ----------
const entry = (over: object = {}, uid = MEMBER) => ({ ...entryDoc(uid), createdAt: SV(), ...over });
const newEntry = (f: Firestore, over: object = {}, uid = MEMBER, cid = C1) =>
  setDoc(doc(f, `circles/${cid}/entries/n1`), entry(over, uid));
const editEntry = (f: Firestore, data: object) => updateDoc(doc(f, `circles/${C1}/entries/e1`), data);
const newHandoff = (f: Firestore, over: object = {}, uid = MEMBER, cid = C1) =>
  setDoc(doc(f, `circles/${cid}/handoffs/n1`), { ...handoffDoc(uid), createdAt: SV(), ...over });
const newDigest = (f: Firestore, over: object = {}, uid = MEMBER, cid = C1) =>
  setDoc(doc(f, `circles/${cid}/digests/n1`), { ...digestDoc(uid), createdAt: SV(), ...over });
const newInvite = (f: Firestore, code: string, over: object = {}) =>
  setDoc(doc(f, `invites/${code}`), {
    circleId: C1,
    circleName: 'Smith family',
    createdBy: OWNER,
    createdAt: SV(),
    expiresAt: ts(6 * DAY),
    ...over,
  });
const join = (f: Firestore, uid: string, o: { name?: string; mirror?: boolean; code?: string } = {}) => {
  const b = writeBatch(f);
  b.set(doc(f, `circles/${C1}/members/${uid}`), {
    role: 'member',
    displayName: 'Joiner',
    joinedAt: SV(),
    inviteCode: o.code ?? INVITE,
  });
  if (o.mirror !== false)
    b.set(doc(f, `users/${uid}/memberships/${C1}`), { circleId: C1, name: o.name ?? 'Smith family', role: 'member' });
  return b.commit();
};
const createCircle = (f: Firestore, uid: string, cid: string, mirrorName?: string) => {
  const b = writeBatch(f);
  b.set(doc(f, `circles/${cid}`), { ...circleDoc(uid), createdAt: SV() });
  b.set(doc(f, `circles/${cid}/members/${uid}`), { role: 'owner', displayName: 'Me', joinedAt: SV() });
  b.set(doc(f, `users/${uid}/memberships/${cid}`), { circleId: cid, name: mirrorName ?? 'Smith family', role: 'owner' });
  return b.commit();
};
const removeAndBan = (f: Firestore, who: string, o: { by?: string; banData?: object; banId?: string } = {}) => {
  const b = writeBatch(f);
  b.delete(doc(f, `circles/${C1}/members/${who}`));
  b.set(doc(f, `circles/${C1}/bans/${o.banId ?? who}`), { bannedBy: o.by ?? OWNER, createdAt: SV(), ...(o.banData ?? {}) });
  b.update(doc(f, `circles/${C1}`), { invitesValidAfter: SV() }); // M7 retest: revoke old codes (retest.test.ts)
  return b.commit();
};
const tombstone = (f: Firestore, over: object = {}, cid = C1) =>
  updateDoc(doc(f, `circles/${cid}`), { deleted: true, deletedAt: SV(), name: '', recipientAlias: '', ...over });
/** Admin-side: owner renamed c1 after INVITE was created (INVITE.circleName is now stale). */
const renamed = (f: Firestore) => updateDoc(doc(f, `circles/${C1}`), { name: 'Smith-Khan family' });
/** Admin-side: circle c1 is tombstoned (step 1 of the delete order), children still present. */
const tombstoned = (f: Firestore) =>
  updateDoc(doc(f, `circles/${C1}`), { deleted: true, deletedAt: ts(), name: '', recipientAlias: '' });

const CASES: Case[] = [
  // ======================= M7: bans =======================
  { id: 'BAN-01 owner removes + bans in one batch', as: OWNER, expect: 'allow', run: (f) => removeAndBan(f, MEMBER2) },
  { id: 'BAN-02 owner removes another member without a ban', as: OWNER, expect: 'deny', run: (f) => deleteDoc(doc(f, `circles/${C1}/members/${MEMBER2}`)) },
  { id: 'BAN-03 ban without removing the member (member doc still exists after batch)', as: OWNER, expect: 'deny', run: (f) => setDoc(doc(f, `circles/${C1}/bans/${MEMBER2}`), { bannedBy: OWNER, createdAt: SV() }) },
  { id: 'BAN-04 ban for a uid that is not a member (pre-emptive)', as: OWNER, expect: 'allow', run: (f) => setDoc(doc(f, `circles/${C1}/bans/${NONMEMBER}`), { bannedBy: OWNER, createdAt: SV() }) },
  { id: 'BAN-05 ban doc id differs from the removed member', as: OWNER, expect: 'deny', run: (f) => removeAndBan(f, MEMBER2, { banId: NONMEMBER }) },
  { id: 'BAN-06 ban with client createdAt', as: OWNER, expect: 'deny', run: (f) => removeAndBan(f, MEMBER2, { banData: { createdAt: ts() } }) },
  { id: 'BAN-07 ban with bannedBy another uid', as: OWNER, expect: 'deny', run: (f) => removeAndBan(f, MEMBER2, { by: MEMBER }) },
  { id: 'BAN-08 ban with extra field', as: OWNER, expect: 'deny', run: (f) => removeAndBan(f, MEMBER2, { banData: { reason: 'x' } }) },
  { id: 'BAN-09 owner bans self', as: OWNER, expect: 'deny', run: (f) => { const b = writeBatch(f); b.delete(doc(f, `circles/${C1}/members/${OWNER}`)); b.set(doc(f, `circles/${C1}/bans/${OWNER}`), { bannedBy: OWNER, createdAt: SV() }); return b.commit(); } },
  { id: 'BAN-10 member writes a ban for a non-member', as: MEMBER, expect: 'deny', run: (f) => setDoc(doc(f, `circles/${C1}/bans/${NONMEMBER}`), { bannedBy: MEMBER, createdAt: SV() }) },
  { id: 'BAN-11 member removes + bans another member', as: MEMBER, expect: 'deny', run: (f) => removeAndBan(f, MEMBER2, { by: MEMBER }) },
  { id: 'BAN-12 non-member writes a ban', as: NONMEMBER, expect: 'deny', run: (f) => setDoc(doc(f, `circles/${C1}/bans/zed`), { bannedBy: NONMEMBER, createdAt: SV() }) },
  { id: 'BAN-13 owner of c2 writes a ban into c1', as: OTHER, expect: 'deny', run: (f) => setDoc(doc(f, `circles/${C1}/bans/zed`), { bannedBy: OTHER, createdAt: SV() }) },
  { id: 'BAN-14 unauthenticated writes a ban', as: null, expect: 'deny', run: (f) => setDoc(doc(f, `circles/${C1}/bans/zed`), { bannedBy: 'x', createdAt: SV() }) },
  { id: 'BAN-15 banned user re-joins with a still-valid invite', as: BANNED, expect: 'deny', run: (f) => join(f, BANNED) },
  { id: 'BAN-16 banned user re-joins, member doc only (no mirror)', as: BANNED, expect: 'deny', run: (f) => join(f, BANNED, { mirror: false }) },
  { id: 'BAN-17 un-banned user re-joins with a valid invite', as: BANNED, expect: 'allow', setup: (f) => deleteDoc(doc(f, `circles/${C1}/bans/${BANNED}`)), run: (f) => join(f, BANNED) },
  { id: 'BAN-18 owner un-bans (deletes ban)', as: OWNER, expect: 'allow', run: (f) => deleteDoc(doc(f, `circles/${C1}/bans/${BANNED}`)) },
  { id: 'BAN-19 member deletes a ban', as: MEMBER, expect: 'deny', run: (f) => deleteDoc(doc(f, `circles/${C1}/bans/${BANNED}`)) },
  { id: 'BAN-20 banned user deletes own ban', as: BANNED, expect: 'deny', run: (f) => deleteDoc(doc(f, `circles/${C1}/bans/${BANNED}`)) },
  { id: 'BAN-21 member reads a ban', as: MEMBER, expect: 'deny', run: (f) => getDoc(doc(f, `circles/${C1}/bans/${BANNED}`)) },
  { id: 'BAN-22 member lists bans', as: MEMBER, expect: 'deny', run: (f) => getDocs(collection(f, `circles/${C1}/bans`)) },
  { id: 'BAN-23 banned user reads own ban', as: BANNED, expect: 'deny', run: (f) => getDoc(doc(f, `circles/${C1}/bans/${BANNED}`)) },
  { id: 'BAN-24 owner lists bans', as: OWNER, expect: 'allow', run: (f) => getDocs(collection(f, `circles/${C1}/bans`)) },
  { id: 'BAN-25 owner updates a ban', as: OWNER, expect: 'deny', run: (f) => updateDoc(doc(f, `circles/${C1}/bans/${BANNED}`), { bannedBy: OWNER }) },
  { id: 'BAN-26 member leaves voluntarily (no ban needed)', as: MEMBER2, expect: 'allow', run: (f) => deleteDoc(doc(f, `circles/${C1}/members/${MEMBER2}`)) },
  { id: 'BAN-27 member who left voluntarily re-joins', as: MEMBER2, expect: 'allow', setup: (f) => deleteDoc(doc(f, `circles/${C1}/members/${MEMBER2}`)), run: (f) => join(f, MEMBER2) },
  { id: 'BAN-28 ban in another circle does not block joining c1', as: NONMEMBER, expect: 'allow', setup: (f) => setDoc(doc(f, `circles/${C2}/bans/${NONMEMBER}`), { bannedBy: OTHER, createdAt: ts() }), run: (f) => join(f, NONMEMBER) },

  // ======================= M8: tombstone delete =======================
  { id: 'DEL-01 owner tombstones circle (step 1 of delete order)', as: OWNER, expect: 'allow', run: (f) => tombstone(f) },
  { id: 'DEL-02 member tombstones circle', as: MEMBER, expect: 'deny', run: (f) => tombstone(f) },
  { id: 'DEL-03 other circle owner tombstones c1', as: OTHER, expect: 'deny', run: (f) => tombstone(f) },
  { id: 'DEL-04 tombstone with deleted: false', as: OWNER, expect: 'deny', run: (f) => tombstone(f, { deleted: false }) },
  { id: 'DEL-05 tombstone with client deletedAt', as: OWNER, expect: 'deny', run: (f) => tombstone(f, { deletedAt: ts() }) },
  { id: 'DEL-06 tombstone keeping the name (must be blanked)', as: OWNER, expect: 'deny', run: (f) => tombstone(f, { name: 'Smith family' }) },
  { id: 'DEL-07 tombstone keeping the alias (must be blanked)', as: OWNER, expect: 'deny', run: (f) => tombstone(f, { recipientAlias: 'Grandma' }) },
  { id: 'DEL-08 tombstone without deletedAt', as: OWNER, expect: 'deny', run: (f) => updateDoc(doc(f, `circles/${C1}`), { deleted: true, name: '', recipientAlias: '' }) },
  { id: 'DEL-09 tombstone plus extra field', as: OWNER, expect: 'deny', run: (f) => tombstone(f, { demo: true }) },
  { id: 'DEL-10 un-delete a tombstoned circle', as: OWNER, expect: 'deny', setup: tombstoned, run: (f) => updateDoc(doc(f, `circles/${C1}`), { deleted: false }) },
  { id: 'DEL-11 rename a tombstoned circle', as: OWNER, expect: 'deny', setup: tombstoned, run: (f) => updateDoc(doc(f, `circles/${C1}`), { name: 'Back', recipientAlias: 'Gran' }) },
  { id: 'DEL-12 tombstone again (re-stamp)', as: OWNER, expect: 'deny', setup: tombstoned, run: (f) => tombstone(f) },
  { id: 'DEL-13 hard delete of a tombstoned circle', as: OWNER, expect: 'deny', setup: tombstoned, run: (f) => deleteDoc(doc(f, `circles/${C1}`)) },
  { id: 'DEL-14 member still gets the tombstone doc (client shows "deleted")', as: MEMBER, expect: 'allow', setup: tombstoned, run: (f) => getDoc(doc(f, `circles/${C1}`)) },
  { id: 'DEL-15 member reads entries of a tombstoned circle', as: MEMBER, expect: 'deny', setup: tombstoned, run: (f) => getDocs(collection(f, `circles/${C1}/entries`)) },
  { id: 'DEL-16 member reads one entry of a tombstoned circle', as: MEMBER, expect: 'deny', setup: tombstoned, run: (f) => getDoc(doc(f, `circles/${C1}/entries/e1`)) },
  { id: 'DEL-17 member lists members of a tombstoned circle', as: MEMBER, expect: 'deny', setup: tombstoned, run: (f) => getDocs(collection(f, `circles/${C1}/members`)) },
  { id: 'DEL-18 member reads handoffs of a tombstoned circle', as: MEMBER, expect: 'deny', setup: tombstoned, run: (f) => getDocs(collection(f, `circles/${C1}/handoffs`)) },
  { id: 'DEL-19 member reads digests of a tombstoned circle', as: MEMBER, expect: 'deny', setup: tombstoned, run: (f) => getDocs(collection(f, `circles/${C1}/digests`)) },
  { id: 'DEL-20 owner lists entries of a tombstoned circle (cleanup)', as: OWNER, expect: 'allow', setup: tombstoned, run: (f) => getDocs(collection(f, `circles/${C1}/entries`)) },
  { id: 'DEL-21 owner lists members of a tombstoned circle (cleanup)', as: OWNER, expect: 'allow', setup: tombstoned, run: (f) => getDocs(collection(f, `circles/${C1}/members`)) },
  { id: 'DEL-22 owner deletes an entry of a tombstoned circle', as: OWNER, expect: 'allow', setup: tombstoned, run: (f) => deleteDoc(doc(f, `circles/${C1}/entries/e1`)) },
  { id: 'DEL-23 owner deletes a handoff of a tombstoned circle', as: OWNER, expect: 'allow', setup: tombstoned, run: (f) => deleteDoc(doc(f, `circles/${C1}/handoffs/h1`)) },
  { id: 'DEL-24 owner deletes a digest of a tombstoned circle', as: OWNER, expect: 'allow', setup: tombstoned, run: (f) => deleteDoc(doc(f, `circles/${C1}/digests/d1`)) },
  { id: 'DEL-25 owner removes a member of a tombstoned circle without a ban', as: OWNER, expect: 'allow', setup: tombstoned, run: (f) => deleteDoc(doc(f, `circles/${C1}/members/${MEMBER}`)) },
  { id: 'DEL-26 owner deletes a ban of a tombstoned circle', as: OWNER, expect: 'allow', setup: tombstoned, run: (f) => deleteDoc(doc(f, `circles/${C1}/bans/${BANNED}`)) },
  { id: 'DEL-27 owner deletes an invite of a tombstoned circle', as: OWNER, expect: 'allow', setup: tombstoned, run: (f) => deleteDoc(doc(f, `invites/${INVITE}`)) },
  { id: 'DEL-28 owner deletes own member doc last', as: OWNER, expect: 'allow', setup: tombstoned, run: (f) => deleteDoc(doc(f, `circles/${C1}/members/${OWNER}`)) },
  { id: 'DEL-29 member leaves a tombstoned circle', as: MEMBER, expect: 'allow', setup: tombstoned, run: (f) => deleteDoc(doc(f, `circles/${C1}/members/${MEMBER}`)) },
  { id: 'DEL-30 member creates an entry in a tombstoned circle', as: MEMBER, expect: 'deny', setup: tombstoned, run: (f) => newEntry(f) },
  { id: 'DEL-31 owner creates an entry in a tombstoned circle', as: OWNER, expect: 'deny', setup: tombstoned, run: (f) => newEntry(f, {}, OWNER) },
  { id: 'DEL-32 author edits an entry in a tombstoned circle', as: MEMBER, expect: 'deny', setup: tombstoned, run: (f) => editEntry(f, { edited: true }) },
  { id: 'DEL-33 member creates a handoff in a tombstoned circle', as: MEMBER, expect: 'deny', setup: tombstoned, run: (f) => newHandoff(f) },
  { id: 'DEL-34 member creates a digest in a tombstoned circle', as: MEMBER, expect: 'deny', setup: tombstoned, run: (f) => newDigest(f) },
  { id: 'DEL-35 owner creates an invite for a tombstoned circle', as: OWNER, expect: 'deny', setup: tombstoned, run: (f) => newInvite(f, 'QWERTYUPAS') },
  { id: 'DEL-36 owner bans in a tombstoned circle', as: OWNER, expect: 'deny', setup: tombstoned, run: (f) => setDoc(doc(f, `circles/${C1}/bans/${NONMEMBER}`), { bannedBy: OWNER, createdAt: SV() }) },
  { id: 'DEL-37 invite holder joins a tombstoned circle', as: NONMEMBER, expect: 'deny', setup: tombstoned, run: (f) => join(f, NONMEMBER, { name: '' }) },
  { id: 'DEL-38 invite holder joins a tombstoned circle, member doc only', as: NONMEMBER, expect: 'deny', setup: tombstoned, run: (f) => join(f, NONMEMBER, { mirror: false }) },
  { id: 'DEL-39 id holder re-creates a tombstoned circle (create batch)', as: NONMEMBER, expect: 'deny', setup: tombstoned, run: (f) => createCircle(f, NONMEMBER, C1) },
  { id: 'DEL-40 id holder writes owner member doc into a tombstoned circle', as: NONMEMBER, expect: 'deny', setup: tombstoned, run: (f) => setDoc(doc(f, `circles/${C1}/members/${NONMEMBER}`), { role: 'owner', displayName: 'Carol', joinedAt: SV() }) },
  { id: 'DEL-41 interrupted delete: id holder re-creates after children partly deleted', as: NONMEMBER, expect: 'deny', setup: async (f) => { await tombstoned(f); await deleteDoc(doc(f, `circles/${C1}/entries/e1`)); await deleteDoc(doc(f, `circles/${C1}/members/${MEMBER}`)); }, run: (f) => createCircle(f, NONMEMBER, C1) },
  { id: 'DEL-42 interrupted delete: stale member reads the orphaned handoffs', as: MEMBER2, expect: 'deny', setup: async (f) => { await tombstoned(f); await deleteDoc(doc(f, `circles/${C1}/entries/e1`)); await deleteDoc(doc(f, `circles/${C1}/members/${OWNER}`)); }, run: (f) => getDocs(collection(f, `circles/${C1}/handoffs`)) },
  { id: 'DEL-43 interrupted delete: owner resumes and deletes the remaining handoff', as: OWNER, expect: 'allow', setup: async (f) => { await tombstoned(f); await deleteDoc(doc(f, `circles/${C1}/entries/e1`)); }, run: (f) => deleteDoc(doc(f, `circles/${C1}/handoffs/h1`)) },
  { id: 'DEL-44 id holder plants an owner member doc for a never-created circle id', as: NONMEMBER, expect: 'deny', run: (f) => setDoc(doc(f, `circles/ghost/members/${NONMEMBER}`), { role: 'owner', displayName: 'Carol', joinedAt: SV() }) },
  { id: 'DEL-45 stale member doc without circle doc cannot write entries (live() needs the circle)', as: MEMBER, expect: 'deny', setup: async (f) => { await setDoc(doc(f, `circles/ghost/members/${MEMBER}`), { role: 'member', displayName: 'Bob', joinedAt: ts(), inviteCode: INVITE }); }, run: (f) => newEntry(f, {}, MEMBER, 'ghost') },
  { id: 'DEL-46 stale member doc without circle doc cannot read entries', as: MEMBER, expect: 'deny', setup: async (f) => { await setDoc(doc(f, `circles/ghost/members/${MEMBER}`), { role: 'member', displayName: 'Bob', joinedAt: ts(), inviteCode: INVITE }); await setDoc(doc(f, `circles/ghost/entries/o1`), { ...entryDoc(OWNER), createdAt: ts() }); }, run: (f) => getDocs(collection(f, `circles/ghost/entries`)) },
  { id: 'DEL-47 live circle still renames (boundary for !deleted)', as: OWNER, expect: 'allow', run: (f) => updateDoc(doc(f, `circles/${C1}`), { name: 'Smith-Khan family' }) },

  // ======================= L1: entry items =======================
  { id: 'L1-01 item text 120 chars (boundary)', as: MEMBER, expect: 'allow', run: (f) => newEntry(f, { items: [item({ text: s(120) })] }) },
  { id: 'L1-02 item text 121 chars', as: MEMBER, expect: 'deny', run: (f) => newEntry(f, { items: [item({ text: s(121) })] }) },
  { id: 'L1-03 item text empty', as: MEMBER, expect: 'deny', run: (f) => newEntry(f, { items: [item({ text: '' })] }) },
  { id: 'L1-04 item value 120 chars (boundary)', as: MEMBER, expect: 'allow', run: (f) => newEntry(f, { items: [item({ value: s(120) })] }) },
  { id: 'L1-05 item value 121 chars', as: MEMBER, expect: 'deny', run: (f) => newEntry(f, { items: [item({ value: s(121) })] }) },
  { id: 'L1-06 item value empty (allowed)', as: MEMBER, expect: 'allow', run: (f) => newEntry(f, { items: [item({ value: '' })] }) },
  { id: 'L1-07 item kind not in enum', as: MEMBER, expect: 'deny', run: (f) => newEntry(f, { items: [item({ kind: 'drug' })] }) },
  { id: 'L1-08 every kind in the enum', as: MEMBER, expect: 'allow', run: (f) => newEntry(f, { items: ['med', 'symptom', 'meal', 'mood', 'vitals', 'activity', 'note'].map((k) => item({ kind: k })) }) },
  { id: 'L1-09 item kind wrong type', as: MEMBER, expect: 'deny', run: (f) => newEntry(f, { items: [item({ kind: 1 })] }) },
  { id: 'L1-10 item is a string, not a map', as: MEMBER, expect: 'deny', run: (f) => newEntry(f, { items: ['Took tablets'] }) },
  { id: 'L1-11 item is a number, not a map (nested arrays are rejected by the SDK itself)', as: MEMBER, expect: 'deny', run: (f) => newEntry(f, { items: [42] }) },
  { id: 'L1-12 item extra key', as: MEMBER, expect: 'deny', run: (f) => newEntry(f, { items: [item({ html: '<b>' })] }) },
  { id: 'L1-13 item missing value key', as: MEMBER, expect: 'deny', run: (f) => newEntry(f, { items: [{ kind: 'note', text: 'x' }] }) },
  { id: 'L1-14 item text wrong type', as: MEMBER, expect: 'deny', run: (f) => newEntry(f, { items: [item({ text: 5 })] }) },
  { id: 'L1-15 item value wrong type', as: MEMBER, expect: 'deny', run: (f) => newEntry(f, { items: [item({ value: null })] }) },
  { id: 'L1-16 8 items, bad one at index 7 (last)', as: MEMBER, expect: 'deny', run: (f) => newEntry(f, { items: itemsWith(8, 7, item({ text: s(121) })) }) },
  { id: 'L1-17 8 items, bad one at index 3', as: MEMBER, expect: 'deny', run: (f) => newEntry(f, { items: itemsWith(8, 3, item({ kind: 'x' })) }) },
  { id: 'L1-18 8 items, bad one at index 0', as: MEMBER, expect: 'deny', run: (f) => newEntry(f, { items: itemsWith(8, 0, 'str') }) },
  { id: 'L1-19 8 valid items with 120-char text each (boundary)', as: MEMBER, expect: 'allow', run: (f) => newEntry(f, { items: Array.from({ length: 8 }, () => item({ text: s(120), value: s(120) })) }) },
  { id: 'L1-20 empty items list (allowed by rules)', as: MEMBER, expect: 'allow', run: (f) => newEntry(f, { items: [] }) },
  { id: 'L1-21 Urdu item text 120 chars (size() counts characters)', as: MEMBER, expect: 'allow', run: (f) => newEntry(f, { items: [item({ text: s(120, URDU) })] }) },
  { id: 'L1-22 Urdu item text 121 chars', as: MEMBER, expect: 'deny', run: (f) => newEntry(f, { items: [item({ text: s(121, URDU) })] }) },
  { id: 'L1-23 emoji item text: 60 emoji = 120 UTF-16 units (JS clip output)', as: MEMBER, expect: 'allow', run: (f) => newEntry(f, { items: [item({ text: s(60, EMOJI) })] }) },
  { id: 'L1-24 author update with a bad item', as: MEMBER, expect: 'deny', run: (f) => editEntry(f, { items: [item({ kind: 'drug' })], edited: true }) },
  { id: 'L1-25 author update with valid items (boundary)', as: MEMBER, expect: 'allow', run: (f) => editEntry(f, { items: [item({ kind: 'mood', text: 'Calm' })], edited: true }) },
  // followUps
  { id: 'L1-26 followUp 120 chars (boundary)', as: MEMBER, expect: 'allow', run: (f) => newEntry(f, { followUps: [s(120)] }) },
  { id: 'L1-27 followUp 121 chars', as: MEMBER, expect: 'deny', run: (f) => newEntry(f, { followUps: [s(121)] }) },
  { id: 'L1-28 followUp empty string', as: MEMBER, expect: 'deny', run: (f) => newEntry(f, { followUps: [''] }) },
  { id: 'L1-29 followUp wrong type (map)', as: MEMBER, expect: 'deny', run: (f) => newEntry(f, { followUps: [{ t: 'x' }] }) },
  { id: 'L1-30 4 followUps, bad one at index 3', as: MEMBER, expect: 'deny', run: (f) => newEntry(f, { followUps: strsWith(4, 3, s(121)) }) },
  { id: 'L1-31 author update with a bad followUp', as: MEMBER, expect: 'deny', run: (f) => editEntry(f, { followUps: [7], edited: true }) },
  // digest patterns / doctorQuestions
  { id: 'L1-32 pattern 300 chars (boundary)', as: MEMBER, expect: 'allow', run: (f) => newDigest(f, { patterns: [s(300)] }) },
  { id: 'L1-33 pattern 301 chars', as: MEMBER, expect: 'deny', run: (f) => newDigest(f, { patterns: [s(301)] }) },
  { id: 'L1-34 5 patterns, bad one at index 4', as: MEMBER, expect: 'deny', run: (f) => newDigest(f, { patterns: strsWith(5, 4, s(301)) }) },
  { id: 'L1-35 pattern wrong type (number)', as: MEMBER, expect: 'deny', run: (f) => newDigest(f, { patterns: [42] }) },
  { id: 'L1-36 pattern empty string', as: MEMBER, expect: 'deny', run: (f) => newDigest(f, { patterns: [''] }) },
  { id: 'L1-37 doctorQuestion 300 chars (boundary)', as: MEMBER, expect: 'allow', run: (f) => newDigest(f, { doctorQuestions: [s(300)] }) },
  { id: 'L1-38 doctorQuestion 301 chars', as: MEMBER, expect: 'deny', run: (f) => newDigest(f, { doctorQuestions: [s(301)] }) },
  { id: 'L1-39 8 doctorQuestions, bad one at index 7', as: MEMBER, expect: 'deny', run: (f) => newDigest(f, { doctorQuestions: strsWith(8, 7, { q: 1 }) }) },
  { id: 'L1-40 8 doctorQuestions, bad one at index 4', as: MEMBER, expect: 'deny', run: (f) => newDigest(f, { doctorQuestions: strsWith(8, 4, '') }) },
  { id: 'L1-41 5 patterns + 8 questions, all 300 chars (boundary)', as: MEMBER, expect: 'allow', run: (f) => newDigest(f, { patterns: Array.from({ length: 5 }, () => s(300)), doctorQuestions: Array.from({ length: 8 }, () => s(300)) }) },
  { id: 'L1-42 empty patterns and questions (allowed)', as: MEMBER, expect: 'allow', run: (f) => newDigest(f, { patterns: [], doctorQuestions: [] }) },
  { id: 'L1-43 worst-case create: 8x120-char items, 4x120 followUps, rawNote 1200 (expression limit)', as: MEMBER, expect: 'allow', run: (f) => newEntry(f, { items: Array.from({ length: 8 }, () => item({ kind: 'vitals', text: s(120), value: s(120) })), followUps: Array.from({ length: 4 }, () => s(120)), rawNote: s(1200) }) },
  { id: 'L1-44 worst-case author update: 8 items + 4 followUps (expression limit)', as: MEMBER, expect: 'allow', setup: (f) => setDoc(doc(f, `circles/${C1}/entries/e1`), { ...entryDoc(MEMBER), rawNote: s(1200), createdAt: ts() }), run: (f) => editEntry(f, { items: Array.from({ length: 8 }, () => item({ text: s(120), value: s(120) })), followUps: Array.from({ length: 4 }, () => s(120)), redFlag: true, edited: true }) },

  // ======================= L2: authorName binding =======================
  { id: 'L2-01 authorName of another member (impersonation)', as: MEMBER, expect: 'deny', run: (f) => newEntry(f, { authorName: 'Alice' }) },
  { id: 'L2-02 authorName equals own displayName', as: MEMBER, expect: 'allow', run: (f) => newEntry(f, { authorName: 'Bob' }) },
  { id: 'L2-03 authorName differs only in case', as: MEMBER, expect: 'deny', run: (f) => newEntry(f, { authorName: 'bob' }) },
  { id: 'L2-04 owner entry with own name', as: OWNER, expect: 'allow', run: (f) => newEntry(f, {}, OWNER) },
  { id: 'L2-05 demo circle: seed entry with persona name', as: DEMO, expect: 'allow', run: (f) => newEntry(f, { authorName: 'Aunt Rosa', source: 'seed', modelVersion: '' }, DEMO, C3) },
  { id: 'L2-06 demo circle: non-seed entry with persona name', as: DEMO, expect: 'deny', run: (f) => newEntry(f, { authorName: 'Aunt Rosa', source: 'cloud' }, DEMO, C3) },
  { id: 'L2-07 demo circle: non-seed entry with own name', as: DEMO, expect: 'allow', run: (f) => newEntry(f, { authorName: 'Judge', source: 'on_device' }, DEMO, C3) },
  { id: 'L2-08 non-demo circle: seed entry with own name', as: MEMBER, expect: 'deny', run: (f) => newEntry(f, { source: 'seed' }) },
  { id: 'L2-09 author edit keeps a valid entry (authorName not re-bound on update)', as: MEMBER, expect: 'allow', run: (f) => editEntry(f, { redFlag: true, edited: true }) },

  // ======================= L3: invite code alphabet =======================
  { id: 'L3-01 code of early letters (boundary of the alphabet)', as: OWNER, expect: 'allow', run: (f) => newInvite(f, 'BCDEFGHJKM') },
  { id: 'L3-02 code of digits 2-9 and late letters', as: OWNER, expect: 'allow', run: (f) => newInvite(f, 'MNPQRSTUVW') },
  { id: 'L3-03 code XYZ23456789 subset', as: OWNER, expect: 'allow', run: (f) => newInvite(f, 'XYZ2345678') },
  { id: 'L3-04 code with letter I', as: OWNER, expect: 'deny', run: (f) => newInvite(f, 'ABCDEFGHIK') },
  { id: 'L3-05 code with letter L', as: OWNER, expect: 'deny', run: (f) => newInvite(f, 'ABCDEFGHLK') },
  { id: 'L3-06 code with letter O', as: OWNER, expect: 'deny', run: (f) => newInvite(f, 'ABCDEFGHOK') },
  { id: 'L3-07 code with digit 0', as: OWNER, expect: 'deny', run: (f) => newInvite(f, 'ABCDEFGH0K') },
  { id: 'L3-08 code with digit 1', as: OWNER, expect: 'deny', run: (f) => newInvite(f, 'ABCDEFGH1K') },
  { id: 'L3-09 lowercase code', as: OWNER, expect: 'deny', run: (f) => newInvite(f, 'abcdefghjk') },
  { id: 'L3-10 code with a symbol', as: OWNER, expect: 'deny', run: (f) => newInvite(f, 'ABCDEFGH-K') },
  { id: 'L3-11 code with a space', as: OWNER, expect: 'deny', run: (f) => newInvite(f, 'ABCDE FGHK') },
  { id: 'L3-12 code with non-ASCII letter', as: OWNER, expect: 'deny', run: (f) => newInvite(f, 'ABCDEFGHÄK') },

  // ======================= L4: mirror name =======================
  { id: 'L4-01 join batch with mirror name = circle name', as: NONMEMBER, expect: 'allow', run: (f) => join(f, NONMEMBER) },
  { id: 'L4-02 join batch with a different mirror name', as: NONMEMBER, expect: 'deny', run: (f) => join(f, NONMEMBER, { name: 'Fake family' }) },
  { id: 'L4-03 create batch with a different mirror name', as: NONMEMBER, expect: 'deny', run: (f) => createCircle(f, NONMEMBER, 'cnew', 'Other name') },
  { id: 'L4-04 create batch with mirror name = circle name', as: NONMEMBER, expect: 'allow', run: (f) => createCircle(f, NONMEMBER, 'cnew') },
  { id: 'L4-05 re-create own mirror with a different name', as: MEMBER, expect: 'deny', setup: (f) => deleteDoc(doc(f, `users/${MEMBER}/memberships/${C1}`)), run: (f) => setDoc(doc(f, `users/${MEMBER}/memberships/${C1}`), { circleId: C1, name: 'Renamed', role: 'member' }) },
  { id: 'L4-06 mirror for a circle that does not exist', as: MEMBER, expect: 'deny', run: (f) => setDoc(doc(f, `users/${MEMBER}/memberships/ghost`), { circleId: 'ghost', name: 'Ghost', role: 'member' }) },

  { id: 'L4-07 invite without circleName', as: OWNER, expect: 'deny', run: (f) => setDoc(doc(f, 'invites/QWERTYUPAS'), { circleId: C1, createdBy: OWNER, createdAt: SV(), expiresAt: ts(6 * DAY) }) },
  { id: 'L4-08 invite circleName differs from the circle name', as: OWNER, expect: 'deny', run: (f) => newInvite(f, 'QWERTYUPAS', { circleName: 'Fake family' }) },
  { id: 'L4-09 invite circleName wrong type', as: OWNER, expect: 'deny', run: (f) => newInvite(f, 'QWERTYUPAS', { circleName: 7 }) },
  { id: 'L4-10 invite circleName equals the circle name (boundary)', as: OWNER, expect: 'allow', run: (f) => newInvite(f, 'QWERTYUPAS') },
  { id: 'L4-11 stale invite after rename: join batch with the invite circleName', as: NONMEMBER, expect: 'allow', setup: renamed, run: (f) => join(f, NONMEMBER, { name: 'Smith family' }) },
  { id: 'L4-12 stale invite after rename: join batch with the current circle name', as: NONMEMBER, expect: 'allow', setup: renamed, run: (f) => join(f, NONMEMBER, { name: 'Smith-Khan family' }) },
  { id: 'L4-13 stale invite after rename: join batch with any other name', as: NONMEMBER, expect: 'deny', setup: renamed, run: (f) => join(f, NONMEMBER, { name: 'Fake family' }) },
  { id: 'L4-14 member re-creates mirror with the current name after rename (invite stale)', as: MEMBER, expect: 'allow', setup: async (f) => { await renamed(f); await deleteDoc(doc(f, `users/${MEMBER}/memberships/${C1}`)); }, run: (f) => setDoc(doc(f, `users/${MEMBER}/memberships/${C1}`), { circleId: C1, name: 'Smith-Khan family', role: 'member' }) },
  { id: 'L4-15 owner mirror cannot use an invite name (owner has no inviteCode)', as: OWNER, expect: 'deny', setup: async (f) => { await renamed(f); await deleteDoc(doc(f, `users/${OWNER}/memberships/${C1}`)); }, run: (f) => setDoc(doc(f, `users/${OWNER}/memberships/${C1}`), { circleId: C1, name: 'Smith family', role: 'owner' }) },
  { id: 'L4-16 joiner using another circle invite name in the mirror', as: NONMEMBER, expect: 'deny', run: (f) => join(f, NONMEMBER, { name: 'Jones family' }) },

  // ======================= L5: handoff window =======================
  { id: 'L5-01 fromTime after toTime', as: MEMBER, expect: 'deny', run: (f) => newHandoff(f, { fromTime: ts(-HOUR), toTime: ts(-2 * HOUR) }) },
  { id: 'L5-02 fromTime equals toTime (boundary)', as: MEMBER, expect: 'allow', run: (f) => { const t = ts(-HOUR); return newHandoff(f, { fromTime: t, toTime: t }); } },
  { id: 'L5-03 toTime 10 min in the future', as: MEMBER, expect: 'deny', run: (f) => newHandoff(f, { toTime: ts(10 * MIN) }) },
  { id: 'L5-04 toTime 4 min in the future (boundary, clock skew)', as: MEMBER, expect: 'allow', run: (f) => newHandoff(f, { toTime: ts(4 * MIN) }) },
  { id: 'L5-05 toTime wrong type', as: MEMBER, expect: 'deny', run: (f) => newHandoff(f, { toTime: 'now' }) },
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
if (ids.size !== CASES.length) throw new Error('duplicate hardening case id');

describe('RULES hardening (REVIEW-P1 M7, M8, L1-L5)', () => {
  for (const c of CASES) {
    it(`${c.id} -> ${c.expect.toUpperCase()}`, async () => {
      if (c.setup) await admin(env, c.setup);
      const p = c.run(db(env, c.as));
      await (c.expect === 'allow' ? assertSucceeds(p) : assertFails(p));
    });
  }
});

// Multi-step flows with more than one actor, in the exact order of docs/CLIENT_WRITE_CONTRACT.md.
describe('RULES flows (REVIEW-P1 M7, M8, access-call limits)', () => {
  it('FLOW-01 M7: remove + ban, re-join denied, un-ban, re-join needs a NEW code', async () => {
    const owner = db(env, OWNER);
    const erin = db(env, MEMBER2);
    await assertSucceeds(removeAndBan(owner, MEMBER2));
    await assertFails(getDocs(collection(erin, `circles/${C1}/entries`)));
    await assertFails(join(erin, MEMBER2));
    await assertSucceeds(deleteDoc(doc(owner, `circles/${C1}/bans/${MEMBER2}`)));
    // the old code was revoked by the removal batch (invitesValidAfter), even after un-ban
    await assertFails(join(erin, MEMBER2));
    await assertSucceeds(newInvite(owner, 'NEWCDE2345'));
    await assertSucceeds(join(erin, MEMBER2, { code: 'NEWCDE2345' }));
    await assertSucceeds(getDocs(collection(erin, `circles/${C1}/entries`)));
  });

  it('FLOW-02 M8: full delete order leaves nothing readable and the id cannot be re-created', async () => {
    const owner = db(env, OWNER);
    // 1. tombstone
    await assertSucceeds(tombstone(owner));
    // 2. invites the client knows of
    await assertSucceeds(deleteDoc(doc(owner, `invites/${INVITE}`)));
    // 3. children, each collection listed then deleted (owner may list while tombstoned)
    for (const sub of ['entries', 'handoffs', 'digests', 'bans']) {
      const snap = await assertSucceeds(getDocs(collection(owner, `circles/${C1}/${sub}`)));
      const b = writeBatch(owner);
      snap.docs.forEach((d) => b.delete(d.ref));
      await assertSucceeds(b.commit());
      const after = await getDocs(collection(owner, `circles/${C1}/${sub}`));
      expect(after.size).toBe(0);
    }
    // 4. other members (no ban needed once tombstoned)
    const members = await assertSucceeds(getDocs(collection(owner, `circles/${C1}/members`)));
    const b = writeBatch(owner);
    members.docs.filter((d) => d.id !== OWNER).forEach((d) => b.delete(d.ref));
    await assertSucceeds(b.commit());
    // 5. own mirror, then own member doc last
    await assertSucceeds(deleteDoc(doc(owner, `users/${OWNER}/memberships/${C1}`)));
    await assertSucceeds(deleteDoc(doc(owner, `circles/${C1}/members/${OWNER}`)));
    // the tombstone doc stays; nobody can read it now, nobody can re-create the id
    await assertFails(getDoc(doc(owner, `circles/${C1}`)));
    await assertFails(createCircle(owner, OWNER, C1));
    await assertFails(createCircle(db(env, NONMEMBER), NONMEMBER, C1));
    const left: { children: number; circle?: Record<string, unknown> } = { children: -1 };
    await env.withSecurityRulesDisabled(async (ctx) => {
      const f = ctx.firestore() as unknown as Firestore;
      const subs = await Promise.all(
        ['entries', 'handoffs', 'digests', 'bans', 'members'].map((c) => getDocs(collection(f, `circles/${C1}/${c}`))),
      );
      left.children = subs.reduce((n, q) => n + q.size, 0);
      left.circle = (await getDoc(doc(f, `circles/${C1}`))).data();
    });
    expect(left.children).toBe(0);
    expect(left.circle?.deleted).toBe(true);
    expect(left.circle?.name).toBe('');
    expect(left.circle?.recipientAlias).toBe('');
  });

  it('FLOW-03 M8: delete interrupted after the tombstone, resumed later by the owner', async () => {
    const owner = db(env, OWNER);
    await assertSucceeds(tombstone(owner));
    await assertSucceeds(deleteDoc(doc(owner, `circles/${C1}/entries/e1`)));
    // "crash" here; other actors try to use the half-deleted circle
    await assertFails(getDocs(collection(db(env, MEMBER), `circles/${C1}/handoffs`)));
    await assertFails(newEntry(db(env, MEMBER)));
    await assertFails(join(db(env, NONMEMBER), NONMEMBER, { name: '' }));
    await assertFails(createCircle(db(env, NONMEMBER), NONMEMBER, C1));
    // owner resumes: still sees the remaining children and can finish
    const h = await assertSucceeds(getDocs(collection(owner, `circles/${C1}/handoffs`)));
    expect(h.size).toBe(1);
    await assertSucceeds(deleteDoc(doc(owner, `circles/${C1}/handoffs/h1`)));
  });

  it('FLOW-07 L4: single-batch join (8.4): get invite, take circleName, write member + mirror together', async () => {
    const carol = db(env, NONMEMBER);
    await assertFails(getDoc(doc(carol, `circles/${C1}`))); // not a member yet: cannot read the circle
    const inv = await assertSucceeds(getDoc(doc(carol, `invites/${INVITE}`)));
    const { circleId, circleName } = inv.data() as { circleId: string; circleName: string };
    expect(circleName).toBe('Smith family');
    const b = writeBatch(carol);
    b.set(doc(carol, `circles/${circleId}/members/${NONMEMBER}`), { role: 'member', displayName: 'Carol', joinedAt: SV(), inviteCode: INVITE });
    b.set(doc(carol, `users/${NONMEMBER}/memberships/${circleId}`), { circleId, name: circleName, role: 'member' });
    await assertSucceeds(b.commit());
  });

  it('FLOW-08 L2: author reads own member displayName and uses it as authorName', async () => {
    const erin = db(env, MEMBER2);
    const me = await assertSucceeds(getDoc(doc(erin, `circles/${C1}/members/${MEMBER2}`)));
    await assertSucceeds(newEntry(erin, { authorName: me.data()?.displayName }, MEMBER2));
  });

  it('FLOW-09 limits: cleanup of a tombstoned circle, 100 entries and 25 members per batch', async () => {
    await admin(env, async (f) => {
      await tombstoned(f);
      const b = writeBatch(f);
      for (let i = 0; i < 100; i++) b.set(doc(f, `circles/${C1}/entries/x${i}`), { ...entryDoc(MEMBER), createdAt: ts() });
      for (let i = 0; i < 25; i++)
        b.set(doc(f, `circles/${C1}/members/u${i}`), { role: 'member', displayName: `U${i}`, joinedAt: ts(), inviteCode: INVITE });
      await b.commit();
    });
    const owner = db(env, OWNER);
    const entries = await assertSucceeds(getDocs(collection(owner, `circles/${C1}/entries`)));
    const be = writeBatch(owner);
    entries.docs.forEach((d) => be.delete(d.ref));
    await assertSucceeds(be.commit());
    const members = await assertSucceeds(getDocs(collection(owner, `circles/${C1}/members`)));
    const bm = writeBatch(owner);
    members.docs.filter((d) => d.id !== OWNER).forEach((d) => bm.delete(d.ref));
    await assertSucceeds(bm.commit());
  });

  it('FLOW-04 limits: demo seed batch of 20 entries in a demo circle (5.2 F5)', async () => {
    const f = db(env, DEMO);
    const b = writeBatch(f);
    for (let i = 0; i < 20; i++)
      b.set(doc(f, `circles/${C3}/entries/s${i}`), {
        ...entryDoc(DEMO),
        authorName: ['Maya', 'Leo', 'Aunt Rosa'][i % 3],
        source: 'seed',
        modelVersion: '',
        occurredAt: ts(-(i + 1) * HOUR),
        items: Array.from({ length: 8 }, () => item({ kind: 'med', text: 'Tablets', value: '2' })),
        followUps: ['a', 'b', 'c', 'd'],
        createdAt: SV(),
      });
    await assertSucceeds(b.commit());
  });

  it('FLOW-05 limits: batch of 20 member entries in a normal circle', async () => {
    const f = db(env, MEMBER);
    const b = writeBatch(f);
    for (let i = 0; i < 20; i++)
      b.set(doc(f, `circles/${C1}/entries/b${i}`), {
        ...entryDoc(MEMBER),
        items: Array.from({ length: 8 }, () => item()),
        followUps: ['a', 'b', 'c', 'd'],
        createdAt: SV(),
      });
    await assertSucceeds(b.commit());
  });

  it('FLOW-06 limits: owner removes + bans 3 members in one batch (one revocation stamp)', async () => {
    await admin(env, (f) =>
      Promise.all(
        ['m3', 'm4'].map((m) =>
          setDoc(doc(f, `circles/${C1}/members/${m}`), { role: 'member', displayName: m, joinedAt: ts(), inviteCode: INVITE }),
        ),
      ),
    );
    const f = db(env, OWNER);
    const b = writeBatch(f);
    for (const m of [MEMBER2, 'm3', 'm4']) {
      b.delete(doc(f, `circles/${C1}/members/${m}`));
      b.set(doc(f, `circles/${C1}/bans/${m}`), { bannedBy: OWNER, createdAt: SV() });
    }
    b.update(doc(f, `circles/${C1}`), { invitesValidAfter: SV() });
    await assertSucceeds(b.commit());
  });
});
