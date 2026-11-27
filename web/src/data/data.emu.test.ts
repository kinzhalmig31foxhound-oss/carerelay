// @vitest-environment node
//
// Data layer against the Auth + Firestore emulators (project demo-carerelay only; the frozen rules
// in firebase/firestore.rules are loaded by the emulator). Skipped unless the emulators are up.
//
//   cd firebase
//   firebase emulators:exec --only firestore,auth --project demo-carerelay "cd ../web && npx vitest run src/data/data.emu.test.ts"
//
// Users: J = the app's own initFirebase()/ensureSignedIn() user (demo flow), A/B/C = extra
// anonymous users, each with its own Firebase app, Auth and Firestore instance.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { deleteApp, initializeApp, type FirebaseApp } from 'firebase/app';
import { connectAuthEmulator, inMemoryPersistence, initializeAuth, signInAnonymously } from 'firebase/auth';
import {
  connectFirestoreEmulator,
  doc,
  getDoc,
  getDocs,
  collection,
  initializeFirestore,
  serverTimestamp,
  setDoc,
  terminate,
  Timestamp,
  updateDoc,
  type Firestore,
} from 'firebase/firestore';
import { EMULATOR_HOST, EMULATOR_PORTS, emulatorConfig } from '../firebase-config';
import type { Circle, Entry } from '../model';
import type { DataCtx } from './ctx';
import { DataError, MESSAGES } from './errors';
import { ensureProfile, getActiveCircleId, getProfile, setActiveCircle } from './profile';
import {
  cleanupDeletedCircle,
  createCircle,
  deleteCircle,
  getCircle,
  leaveCircle,
  listBans,
  listPendingDeletes,
  markPendingDelete,
  removeMember,
  resumePendingDelete,
  subscribeCircle,
  subscribeMembers,
  unbanMember,
} from './circles';
import { checkMirror, listMemberships, pruneMemberships } from './memberships';
import { createInvite, joinWithCode, listLocalInvites, lookupInvite } from './invites';
import { addEntry, deleteEntry, subscribeEntries, updateEntry, type EntriesState } from './entries';
import { addHandoff, lastHandoffTime, subscribeHandoffs } from './handoffs';
import { addDigest, subscribeDigests } from './digests';
import { DEMO_CIRCLE_NAME, seedDemoCircle } from './demo';
import { getDataCtx } from './ctx';

const emulatorsUp = Boolean(process.env.FIRESTORE_EMULATOR_HOST && process.env.FIREBASE_AUTH_EMULATOR_HOST);
const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const LONG = 60_000;

async function until<T>(read: () => T | null | undefined | false, ms = 10_000): Promise<T> {
  const end = Date.now() + ms;
  for (;;) {
    const v = read();
    if (v !== null && v !== undefined && v !== false) return v;
    if (Date.now() > end) throw new Error('until(): timed out');
    await new Promise((r) => setTimeout(r, 50));
  }
}

async function expectDataError(p: Promise<unknown>, code: DataError['code'], message?: string) {
  const err: unknown = await p.then(
    () => null,
    (e: unknown) => e,
  );
  expect(err).toBeInstanceOf(DataError);
  expect((err as DataError).code).toBe(code);
  if (message) expect((err as DataError).message).toBe(message);
}

/** Emulator REST with "Bearer owner" bypasses rules: used only to verify what is left on the server. */
async function adminCount(path: string): Promise<number> {
  const host = process.env.FIRESTORE_EMULATOR_HOST ?? `${EMULATOR_HOST}:${EMULATOR_PORTS.firestore}`;
  const res = await fetch(
    `http://${host}/v1/projects/demo-carerelay/databases/(default)/documents/${path}?pageSize=300`,
    { headers: { Authorization: 'Bearer owner' } },
  );
  expect(res.ok).toBe(true);
  const json = (await res.json()) as { documents?: unknown[] };
  return json.documents?.length ?? 0;
}
async function adminGet(path: string): Promise<Record<string, Record<string, unknown>> | null> {
  const host = process.env.FIRESTORE_EMULATOR_HOST ?? `${EMULATOR_HOST}:${EMULATOR_PORTS.firestore}`;
  const res = await fetch(`http://${host}/v1/projects/demo-carerelay/databases/(default)/documents/${path}`, {
    headers: { Authorization: 'Bearer owner' },
  });
  if (res.status === 404) return null;
  const json = (await res.json()) as { fields?: Record<string, Record<string, unknown>> };
  return json.fields ?? {};
}

const apps: FirebaseApp[] = [];
const dbs: Firestore[] = [];

async function makeUser(name: string): Promise<DataCtx> {
  const app = initializeApp(emulatorConfig, name);
  const auth = initializeAuth(app, { persistence: inMemoryPersistence });
  connectAuthEmulator(auth, `http://${EMULATOR_HOST}:${EMULATOR_PORTS.auth}`, { disableWarnings: true });
  const db = initializeFirestore(app, {});
  connectFirestoreEmulator(db, EMULATOR_HOST, EMULATOR_PORTS.firestore);
  const cred = await signInAnonymously(auth);
  expect(app.options.projectId).toBe('demo-carerelay');
  apps.push(app);
  dbs.push(db);
  return { db, uid: cred.user.uid };
}

/** Live timeline probe. */
function watchEntries(ctx: DataCtx, cid: string, pageSize: number) {
  const probe: { state: EntriesState | null; error: DataError | null } = { state: null, error: null };
  const sub = subscribeEntries(
    ctx,
    cid,
    (s) => {
      probe.state = s;
    },
    (e) => {
      probe.error = e;
    },
    pageSize,
  );
  return { probe, sub };
}

const ids = (list: Entry[]) => list.map((e) => e.id);
const isDesc = (list: Entry[]) =>
  list.every((e, i) => i === 0 || (list[i - 1] as Entry).occurredAt.getTime() >= e.occurredAt.getTime());

describe.skipIf(!emulatorsUp)('data layer on emulators', () => {
  let J: DataCtx; // app user (initFirebase), demo flow
  let A: DataCtx; // owner
  let B: DataCtx; // member
  let C: DataCtx; // member who gets removed
  let circle1: Circle;
  let code1 = '';
  const aEntries: string[] = [];
  const bEntries: string[] = [];

  beforeAll(async () => {
    vi.stubEnv('VITE_USE_EMULATORS', '1');
    vi.stubEnv('VITE_RECAPTCHA_KEY', '');
    vi.spyOn(console, 'warn').mockImplementation(() => undefined); // memory-cache fallback notice
    const fb = await import('../firebase');
    const services = fb.initFirebase();
    expect(services.target).toBe('emulator');
    expect(services.app.options.projectId).toBe('demo-carerelay');
    J = await getDataCtx();
    expect(J.db).toBe(services.db);
    A = await makeUser('userA');
    B = await makeUser('userB');
    C = await makeUser('userC');
    dbs.push(services.db);
    apps.push(services.app);
  }, LONG);

  afterAll(async () => {
    for (const db of dbs) await terminate(db);
    for (const app of apps) await deleteApp(app);
    vi.unstubAllEnvs();
  });

  it('profile: ensureProfile creates users/{uid} once; setActiveCircle round-trips', async () => {
    expect(await getProfile(A)).toBeNull();
    expect(await ensureProfile(A, '  Sam  ')).toEqual({ displayName: 'Sam', activeCircleId: null });
    expect(await ensureProfile(A, 'Other')).toEqual({ displayName: 'Sam', activeCircleId: null });
    await ensureProfile(B, 'Bea');
    await ensureProfile(C, 'Cal');
  });

  it('createCircle: one batch (circle + owner member + mirror); active circle saved', async () => {
    circle1 = await createCircle(A, { name: 'Mum care', recipientAlias: 'Mum', displayName: 'Sam' });
    expect(circle1).toMatchObject({ name: 'Mum care', recipientAlias: 'Mum', createdBy: A.uid, demo: false, deleted: false });
    expect(await getCircle(A, circle1.id)).toEqual(circle1);
    expect(await listMemberships(A)).toEqual([{ circleId: circle1.id, name: 'Mum care', role: 'owner' }]);
    expect(await setActiveCircle(A, circle1.id).synced).toBeNull();
    expect((await getProfile(A))?.activeCircleId).toBe(circle1.id);
    expect(await getActiveCircleId(A)).toBe(circle1.id);
  });

  it('createInvite: 10-char code, circleName from the circle, kept locally', async () => {
    const inv = await createInvite(A, circle1.id);
    code1 = inv.code;
    expect(inv.code).toMatch(/^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{10}$/);
    expect(inv.circleName).toBe('Mum care');
    const ttl = inv.expiresAt.getTime() - Date.now();
    expect(ttl).toBeGreaterThan(7 * DAY - 3 * MIN);
    expect(ttl).toBeLessThanOrEqual(7 * DAY - MIN);
    expect(listLocalInvites(A, circle1.id).map((i) => i.code)).toEqual([inv.code]);
    // Members who are not the owner cannot create invites (checked after B joins below).
  });

  it('join: lookup normalises input; one batch; unknown/garbage codes give the same error', async () => {
    const typed = `${code1.slice(0, 5).toLowerCase()} - ${code1.slice(5)}`;
    const preview = await lookupInvite(B, typed);
    expect(preview).toEqual({ code: code1, circleId: circle1.id, circleName: 'Mum care' });
    const m = await joinWithCode(B, typed, 'Bea', preview);
    expect(m).toEqual({ circleId: circle1.id, name: 'Mum care', role: 'member' });
    // joining again is a no-op that returns the existing membership
    expect(await joinWithCode(B, code1, 'Bea')).toEqual(m);
    await expectDataError(lookupInvite(B, 'ZZZZZZZZZZ'), 'not-valid-code', MESSAGES.codeNotValid);
    await expectDataError(lookupInvite(B, 'nope'), 'not-valid-code', MESSAGES.codeNotValid);
    await expectDataError(createInvite(B, circle1.id), 'permission');
    await joinWithCode(C, code1, 'Cal');

    const members: { list: string[] } = { list: [] };
    const unsub = subscribeMembers(A, circle1.id, (l) => { members.list = l.map((x) => `${x.role}:${x.displayName}`); }, () => undefined);
    await until(() => members.list.length === 3);
    unsub();
    expect(members.list[0]).toBe('owner:Sam');
    expect(members.list.slice(1).sort()).toEqual(['member:Bea', 'member:Cal']);
  });

  it('entries: authorName from own member doc, clipping, occurredAt bounds', async () => {
    const now = Date.now();
    for (let i = 1; i <= 4; i++) {
      const r = await addEntry(A, circle1.id, {
        occurredAt: new Date(now - i * 2 * HOUR),
        items: [{ kind: 'med', text: i === 1 ? 'x'.repeat(200) : `Tablet ${i}`, value: '1' }],
        followUps: i === 2 ? ['  Call GP  ', '', 'y'.repeat(130)] : [],
        redFlag: false,
        source: 'none',
        modelVersion: '',
        ...(i === 3 ? { rawNote: 'original note' } : {}),
      });
      expect(await r.synced).toBeNull();
      aEntries.push(r.id);
    }
    for (let i = 1; i <= 3; i++) {
      const r = await addEntry(B, circle1.id, {
        occurredAt: new Date(now - (i * 2 + 1) * HOUR),
        items: [{ kind: 'meal', text: `Lunch ${i}`, value: '' }],
        followUps: [],
        redFlag: i === 1,
        source: 'cloud',
        modelVersion: 'gemini-test',
      });
      expect(await r.synced).toBeNull();
      bEntries.push(r.id);
    }
    const first = (await getDoc(doc(A.db, 'circles', circle1.id, 'entries', aEntries[0] as string))).data();
    expect(first?.authorName).toBe('Sam');
    expect((first?.items as { text: string }[])[0]?.text).toHaveLength(120);
    const second = (await getDoc(doc(A.db, 'circles', circle1.id, 'entries', aEntries[1] as string))).data();
    expect(second?.followUps).toEqual(['Call GP', 'y'.repeat(120)]);
    const third = (await getDoc(doc(A.db, 'circles', circle1.id, 'entries', aEntries[2] as string))).data();
    expect(third?.rawNote).toBe('original note');
    const bDoc = (await getDoc(doc(A.db, 'circles', circle1.id, 'entries', bEntries[0] as string))).data();
    expect(bDoc).toMatchObject({ authorUid: B.uid, authorName: 'Bea', redFlag: true, source: 'cloud', edited: false });

    const base = { items: [{ kind: 'note' as const, text: 'x', value: '' }], followUps: [], redFlag: false, source: 'none' as const, modelVersion: '' };
    await expectDataError(addEntry(A, circle1.id, { ...base, occurredAt: new Date(now - 9 * DAY) }), 'invalid', MESSAGES.tooOld);
    await expectDataError(addEntry(A, circle1.id, { ...base, occurredAt: new Date(now + 10 * MIN) }), 'invalid', MESSAGES.inFuture);
    await expectDataError(addEntry(A, circle1.id, { ...base, items: [], occurredAt: new Date() }), 'invalid', MESSAGES.emptyEntry);
  }, LONG);

  it('timeline: newest first, cursor pagination with loadEarlier, live updates while paged', async () => {
    const { probe, sub } = watchEntries(B, circle1.id, 3);
    const s1 = await until(() => probe.state && !probe.state.fromCache && probe.state);
    expect(s1.entries).toHaveLength(3);
    expect(isDesc(s1.entries)).toBe(true);
    expect(s1.hasMore).toBe(true);
    expect(await sub.loadEarlier()).toBe(true);
    const s2 = await until(() => probe.state?.entries.length === 6 && probe.state);
    expect(isDesc(s2.entries)).toBe(true);
    expect(await sub.loadEarlier()).toBe(false);
    const s3 = await until(() => probe.state?.entries.length === 7 && probe.state);
    expect(isDesc(s3.entries)).toBe(true);
    expect(new Set(ids(s3.entries))).toEqual(new Set([...aEntries, ...bEntries]));
    expect(s3.hasMore).toBe(false);
    expect(await sub.loadEarlier()).toBe(false);
    // a new entry arrives at the top while three pages are open: nothing is dropped
    const r = await addEntry(A, circle1.id, {
      occurredAt: new Date(),
      items: [{ kind: 'mood', text: 'Cheerful', value: '' }],
      followUps: [],
      redFlag: false,
      source: 'on_device',
      modelVersion: 'nano',
    });
    const s4 = await until(() => probe.state?.entries.length === 8 && probe.state);
    expect(s4.entries[0]?.id).toBe(r.id);
    expect(isDesc(s4.entries)).toBe(true);
    expect(await r.synced).toBeNull();
    await until(() => probe.state?.entries.every((e) => !e.pending && e.createdAt instanceof Date));
    aEntries.push(r.id);
    sub.unsubscribe();
    expect(probe.error).toBeNull();
  }, LONG);

  it('update/delete: author edits own (edited: true); others denied; owner may delete any', async () => {
    const bId = bEntries[1] as string;
    const ok = updateEntry(B, circle1.id, bId, { items: [{ kind: 'meal', text: 'Soup', value: 'bowl' }], followUps: ['Buy bread'], redFlag: true });
    expect(await ok.synced).toBeNull();
    const after = (await getDoc(doc(B.db, 'circles', circle1.id, 'entries', bId))).data();
    expect(after).toMatchObject({ edited: true, redFlag: true, followUps: ['Buy bread'], authorName: 'Bea' });
    const denied = updateEntry(B, circle1.id, aEntries[1] as string, { items: [{ kind: 'note', text: 'hack', value: '' }], followUps: [], redFlag: false });
    const err = await denied.synced;
    expect(err?.code).toBe('permission');
    expect(err?.message).toBe(MESSAGES.editOwnOnly);
    expect((await deleteEntry(B, circle1.id, aEntries[2] as string).synced)?.code).toBe('permission');
    expect(await deleteEntry(A, circle1.id, aEntries[3] as string).synced).toBeNull();
    expect(await deleteEntry(A, circle1.id, bEntries[2] as string).synced).toBeNull();
    expect(await deleteEntry(B, circle1.id, bEntries[0] as string).synced).toBeNull();
  }, LONG);

  it('handoff + digest: exact docs accepted; digest lists clipped to 300; lists are live', async () => {
    expect(await lastHandoffTime(B, circle1.id)).toBeNull();
    const h = addHandoff(B, circle1.id, {
      fromTime: new Date(Date.now() - 6 * HOUR),
      text: 'Since last shift: ate well.\nWatch for: dizziness.\nTo do: refill.',
      source: 'cloud',
      modelVersion: 'gemini-test',
    });
    expect(await h.synced).toBeNull();
    const last = await lastHandoffTime(B, circle1.id);
    expect(last).toBeInstanceOf(Date);
    expect(Math.abs((last as Date).getTime() - Date.now())).toBeLessThan(MIN);

    const d = addDigest(A, circle1.id, {
      weekStart: new Date(Date.now() - 7 * DAY),
      summary: 'A steady week.',
      patterns: Array.from({ length: 7 }, (_, i) => `${i} ${'p'.repeat(400)}`),
      doctorQuestions: Array.from({ length: 9 }, (_, i) => `Q${i}? ${'q'.repeat(310)}`),
      partial: true,
      source: 'on_device',
      modelVersion: '',
    });
    expect(await d.synced).toBeNull();

    const seen: { h: number; d: number; patterns: string[]; qs: string[] } = { h: 0, d: 0, patterns: [], qs: [] };
    const u1 = subscribeHandoffs(A, circle1.id, (l) => { seen.h = l.length; }, () => undefined);
    const u2 = subscribeDigests(B, circle1.id, (l) => {
      seen.d = l.length;
      seen.patterns = l[0]?.patterns ?? [];
      seen.qs = l[0]?.doctorQuestions ?? [];
    }, () => undefined);
    await until(() => seen.h === 1 && seen.d === 1);
    u1();
    u2();
    expect(seen.patterns).toHaveLength(5);
    expect(seen.qs).toHaveLength(8);
    expect(seen.patterns.every((p) => p.length <= 300)).toBe(true);
    expect(seen.qs.every((q) => q.length <= 300)).toBe(true);
  }, LONG);

  it('removeMember: one batch (delete + ban + stamp); removed user is cleaned up and stays out', async () => {
    const cEntry = await addEntry(C, circle1.id, {
      occurredAt: new Date(),
      items: [{ kind: 'note', text: 'Visited', value: '' }],
      followUps: [],
      redFlag: false,
      source: 'none',
      modelVersion: '',
    });
    expect(await cEntry.synced).toBeNull();
    await expectDataError(removeMember(A, circle1.id, A.uid), 'invalid', MESSAGES.cannotRemoveSelf);
    await expectDataError(removeMember(B, circle1.id, C.uid), 'permission');
    expect(await removeMember(A, circle1.id, C.uid)).toBe(MESSAGES.invitesCancelled);
    expect(listLocalInvites(A, circle1.id)).toEqual([]); // device codes deleted
    expect((await listBans(A, circle1.id)).map((b) => b.uid)).toEqual([C.uid]);
    await expectDataError(listBans(B, circle1.id), 'permission');
    // old code: gone/revoked -> same "not valid" error; removed user cannot read the circle
    await expectDataError(lookupInvite(C, code1), 'not-valid-code', MESSAGES.codeNotValid);
    await expectDataError(getCircle(C, circle1.id), 'permission');
    expect(await checkMirror(C, circle1.id)).toBe('removed');
    expect(await pruneMemberships(C)).toEqual([circle1.id]);
    expect(await listMemberships(C)).toEqual([]);
    // a NEW code is readable, but the ban blocks the join
    const fresh = await createInvite(A, circle1.id);
    await expectDataError(joinWithCode(C, fresh.code, 'Cal'), 'permission', MESSAGES.banned);
    // un-ban: the new code works; then remove again so a ban exists for the delete flow
    await unbanMember(A, circle1.id, C.uid);
    expect(await listBans(A, circle1.id)).toEqual([]);
    expect((await joinWithCode(C, fresh.code, 'Cal')).role).toBe('member');
    await removeMember(A, circle1.id, C.uid);
    expect(await pruneMemberships(C)).toEqual([circle1.id]);
  }, LONG);

  it('leave: owner is blocked; member leaves (member doc + mirror) and loses access', async () => {
    await expectDataError(leaveCircle(A, circle1.id), 'invalid', MESSAGES.ownerCannotLeave);
    const c2 = await createCircle(A, { name: 'Dad care', recipientAlias: 'Dad', displayName: 'Sam' });
    const inv = await createInvite(A, c2.id);
    await joinWithCode(B, inv.code, 'Bea');
    expect((await listMemberships(B)).map((m) => m.circleId).sort()).toEqual([circle1.id, c2.id].sort());
    await leaveCircle(B, c2.id);
    expect((await listMemberships(B)).map((m) => m.circleId)).toEqual([circle1.id]);
    await expectDataError(getCircle(B, c2.id), 'permission');
    await expectDataError(leaveCircle(A, c2.id), 'invalid', MESSAGES.ownerAlone);
  }, LONG);

  it('deleteCircle: tombstone first, members see deleted, everything cleaned, id never re-usable', async () => {
    const seen: { deleted: boolean; error: DataError | null } = { deleted: false, error: null };
    const unsub = subscribeCircle(B, circle1.id, (c) => { if (c?.deleted) seen.deleted = true; }, (e) => { seen.error = e; });
    await deleteCircle(A, circle1.id);
    unsub();
    expect(listPendingDeletes(A.uid)).toEqual([]);
    expect(seen.deleted || seen.error !== null).toBe(true);
    // server state (rules bypassed via emulator REST): only the tombstone remains
    for (const sub of ['entries', 'handoffs', 'digests', 'bans', 'members'])
      expect(await adminCount(`circles/${circle1.id}/${sub}`)).toBe(0);
    const tomb = await adminGet(`circles/${circle1.id}`);
    expect(tomb?.deleted).toEqual({ booleanValue: true });
    expect(tomb?.name).toEqual({ stringValue: '' });
    expect(tomb?.recipientAlias).toEqual({ stringValue: '' });
    expect(tomb?.deletedAt).toBeDefined();
    expect(await adminCount(`users/${A.uid}/memberships`)).toBe(1); // only "Dad care" left
    // B's member doc was removed by the owner; B's stale mirror is pruned
    expect(await pruneMemberships(B)).toEqual([circle1.id]);
    expect(await listMemberships(B)).toEqual([]);
    expect(await getActiveCircleId(A)).toBeNull();
  }, LONG);

  it('deleteCircle interrupted after the tombstone: member cleans up; owner resumes on next start', async () => {
    const c3 = await createCircle(A, { name: 'Gran care', recipientAlias: 'Gran', displayName: 'Sam' });
    const inv = await createInvite(A, c3.id);
    await joinWithCode(B, inv.code, 'Bea');
    expect(await addEntry(B, c3.id, { occurredAt: new Date(), items: [{ kind: 'note', text: 'Hi', value: '' }], followUps: [], redFlag: false, source: 'none', modelVersion: '' }).then((r) => r.synced)).toBeNull();
    expect(await addHandoff(A, c3.id, { fromTime: new Date(Date.now() - HOUR), text: 'Handoff', source: 'none', modelVersion: '' }).synced).toBeNull();
    // "crash" right after step 1
    markPendingDelete(A.uid, c3.id);
    await updateDoc(doc(A.db, 'circles', c3.id), { deleted: true, deletedAt: serverTimestamp(), name: '', recipientAlias: '' });
    // nobody can write into the half-deleted circle
    const late = await addEntry(B, c3.id, { occurredAt: new Date(), items: [{ kind: 'note', text: 'x', value: '' }], followUps: [], redFlag: false, source: 'none', modelVersion: '' });
    expect((await late.synced)?.code).toBe('permission');
    // member sees deleted and removes own docs
    expect(await getCircle(B, c3.id)).toMatchObject({ deleted: true, name: '' });
    expect(await checkMirror(B, c3.id)).toBe('circle-deleted');
    await cleanupDeletedCircle(B, c3.id);
    expect(await listMemberships(B)).toEqual([]);
    expect(await checkMirror(A, c3.id)).toBe('owner-deleting');
    // owner resumes
    expect(await resumePendingDelete(A)).toEqual([c3.id]);
    expect(listPendingDeletes(A.uid)).toEqual([]);
    for (const sub of ['entries', 'handoffs', 'digests', 'bans', 'members'])
      expect(await adminCount(`circles/${c3.id}/${sub}`)).toBe(0);
    expect(await adminGet(`circles/${c3.id}/members/${A.uid}`)).toBeNull();
    // the id can never be re-created
    await expect(
      setDoc(doc(A.db, 'circles', c3.id), { name: 'x', recipientAlias: 'y', createdBy: A.uid, createdAt: serverTimestamp(), demo: false, schemaVersion: 1 }),
    ).rejects.toMatchObject({ code: 'permission-denied' });
  }, LONG);

  it('circle limit: at most 5 circles per user', async () => {
    // A is in "Dad care" now; add 4 more, the 6th is refused client-side.
    for (let i = 0; i < 4; i++) await createCircle(A, { name: `Circle ${i}`, recipientAlias: 'R', displayName: 'Sam' });
    expect(await listMemberships(A)).toHaveLength(5);
    await expectDataError(createCircle(A, { name: 'Six', recipientAlias: 'R', displayName: 'Sam' }), 'limit', MESSAGES.circleLimit);
  }, LONG);

  it('demo: anonymous app user gets the demo circle with 18 seed entries; idempotent; no invites', async () => {
    const demo = await seedDemoCircle();
    expect(demo).toMatchObject({ name: DEMO_CIRCLE_NAME, demo: true, createdBy: J.uid, deleted: false });
    expect(DEMO_CIRCLE_NAME).toBe('Demo -- Grandpa Joe (fictional)');
    const { probe, sub } = watchEntries(J, demo.id, 50);
    const s = await until(() => probe.state?.entries.length === 18 && probe.state);
    sub.unsubscribe();
    expect(s.hasMore).toBe(false);
    expect(isDesc(s.entries)).toBe(true);
    expect(s.entries.every((e) => e.source === 'seed' && e.authorUid === J.uid)).toBe(true);
    expect(new Set(s.entries.map((e) => e.authorName))).toEqual(new Set(['Maya', 'Leo', 'Aunt Rosa']));
    const oldest = s.entries[s.entries.length - 1] as Entry;
    expect(Date.now() - oldest.occurredAt.getTime()).toBeLessThanOrEqual(3 * DAY + MIN);
    expect(s.entries.filter((e) => e.redFlag)).toHaveLength(1);

    expect((await seedDemoCircle()).id).toBe(demo.id);
    expect((await getDocs(collection(J.db, 'circles', demo.id, 'entries'))).size).toBe(18);
    expect(await getActiveCircleId(J)).toBe(demo.id);
    await expectDataError(createInvite(J, demo.id), 'invalid', MESSAGES.demoNoInvite);
    // and the rules deny it too (N6)
    await expect(
      setDoc(doc(J.db, 'invites', 'DEMQ234567'), {
        circleId: demo.id,
        circleName: demo.name,
        createdBy: J.uid,
        createdAt: serverTimestamp(),
        expiresAt: Timestamp.fromMillis(Date.now() + DAY),
      }),
    ).rejects.toMatchObject({ code: 'permission-denied' });
    // the demo user can still add a normal entry under their own member name
    const r = await addEntry(J, demo.id, { occurredAt: new Date(), items: [{ kind: 'note', text: 'Tried it', value: '' }], followUps: [], redFlag: false, source: 'none', modelVersion: '' });
    expect(await r.synced).toBeNull();
    expect((await getDoc(doc(J.db, 'circles', demo.id, 'entries', r.id))).get('authorName')).toBe('Guest');
  }, LONG);
});
