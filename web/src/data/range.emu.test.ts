// @vitest-environment node
//
// listEntriesBetween() against the Auth + Firestore emulators (project demo-carerelay only; the
// rules in firebase/firestore.rules are loaded by the emulator). Skipped unless the emulators are up.
//
//   cd firebase
//   firebase emulators:exec --only firestore,auth --project demo-carerelay "cd ../web && npx vitest run src/data/range.emu.test.ts"
//
// Note: the emulator does not enforce index requirements; the query (range + orderBy on the same
// single field) is served by the automatic single-field index in production.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { deleteApp, initializeApp, type FirebaseApp } from 'firebase/app';
import {
  connectAuthEmulator,
  inMemoryPersistence,
  initializeAuth,
  signInAnonymously,
} from 'firebase/auth';
import {
  connectFirestoreEmulator,
  initializeFirestore,
  terminate,
  type Firestore,
} from 'firebase/firestore';
import { EMULATOR_HOST, EMULATOR_PORTS, emulatorConfig } from '../firebase-config';
import type { DataCtx } from './ctx';
import { DataError, MESSAGES } from './errors';
import { ensureProfile } from './profile';
import { createCircle } from './circles';
import { createInvite, joinWithCode } from './invites';
import { addEntry } from './entries';
import { digestWindow, handoffWindow, listEntriesBetween } from './range';

const emulatorsUp = Boolean(
  process.env.FIRESTORE_EMULATOR_HOST && process.env.FIREBASE_AUTH_EMULATOR_HOST,
);
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const LONG = 60_000;

const apps: FirebaseApp[] = [];
const dbs: Firestore[] = [];

async function makeUser(name: string): Promise<DataCtx> {
  const app = initializeApp(emulatorConfig, `range-${name}`);
  const auth = initializeAuth(app, { persistence: inMemoryPersistence });
  connectAuthEmulator(auth, `http://${EMULATOR_HOST}:${EMULATOR_PORTS.auth}`, {
    disableWarnings: true,
  });
  const db = initializeFirestore(app, {});
  connectFirestoreEmulator(db, EMULATOR_HOST, EMULATOR_PORTS.firestore);
  const cred = await signInAnonymously(auth);
  expect(app.options.projectId).toBe('demo-carerelay');
  apps.push(app);
  dbs.push(db);
  return { db, uid: cred.user.uid };
}

describe.skipIf(!emulatorsUp)('listEntriesBetween on emulators', () => {
  let A: DataCtx; // owner
  let B: DataCtx; // member
  let X: DataCtx; // not a member
  let cid = '';
  const now = Date.now();
  // occurredAt offsets (hours before now) and author; entries may be up to 7 days old (F1).
  const plan: { hoursAgo: number; by: 'A' | 'B'; text: string }[] = [
    { hoursAgo: 1, by: 'A', text: 'h1' },
    { hoursAgo: 5, by: 'B', text: 'h5' },
    { hoursAgo: 11, by: 'A', text: 'h11' },
    { hoursAgo: 23, by: 'B', text: 'h23' },
    { hoursAgo: 30, by: 'A', text: 'h30' },
    { hoursAgo: 3 * 24, by: 'B', text: 'd3' },
    { hoursAgo: 6 * 24 + 20, by: 'A', text: 'd6' },
  ];

  beforeAll(async () => {
    A = await makeUser('A');
    B = await makeUser('B');
    X = await makeUser('X');
    await ensureProfile(A, 'Maya');
    await ensureProfile(B, 'Leo');
    await ensureProfile(X, 'Stranger');
    const circle = await createCircle(A, {
      name: 'Range care',
      recipientAlias: 'Dad',
      displayName: 'Maya',
    });
    cid = circle.id;
    const inv = await createInvite(A, cid);
    await joinWithCode(B, inv.code, 'Leo');
    for (const p of plan) {
      const w = await addEntry(p.by === 'A' ? A : B, cid, {
        occurredAt: new Date(now - p.hoursAgo * HOUR),
        items: [{ kind: 'note', text: p.text, value: '' }],
        followUps: [],
        redFlag: false,
        source: 'none',
        modelVersion: '',
      });
      expect(await w.synced).toBeNull();
    }
  }, LONG);

  afterAll(async () => {
    for (const db of dbs) await terminate(db);
    for (const app of apps) await deleteApp(app);
  });

  const texts = (list: { items: { text: string }[] }[]) => list.map((e) => e.items[0]?.text);

  it(
    'member reads a 6 h / 12 h / 24 h handoff window, newest first, bounds inclusive',
    async () => {
      const at = new Date(now);
      const six = handoffWindow(6, null, at);
      expect(texts(await listEntriesBetween(B, cid, six.from, six.to))).toEqual(['h1', 'h5']);
      const twelve = handoffWindow(12, null, at);
      expect(texts(await listEntriesBetween(B, cid, twelve.from, twelve.to))).toEqual([
        'h1',
        'h5',
        'h11',
      ]);
      const day = handoffWindow(24, null, at);
      const list = await listEntriesBetween(A, cid, day.from, day.to);
      expect(texts(list)).toEqual(['h1', 'h5', 'h11', 'h23']);
      expect(list.map((e) => e.authorName)).toEqual(['Maya', 'Leo', 'Maya', 'Leo']);
      expect(list.every((e) => !e.pending)).toBe(true);
      // inclusive bounds: a window that starts and ends exactly on an entry's time returns it
      const exact = new Date(now - 5 * HOUR);
      expect(texts(await listEntriesBetween(A, cid, exact, exact))).toEqual(['h5']);
    },
    LONG,
  );

  it(
    'since-last window and the digest weeks; max limits the count',
    async () => {
      const since = handoffWindow('since', new Date(now - 6 * HOUR), new Date(now));
      expect(texts(await listEntriesBetween(B, cid, since.from, since.to))).toEqual(['h1', 'h5']);
      const week = digestWindow('this', new Date(now));
      expect(texts(await listEntriesBetween(B, cid, week.from, week.to))).toEqual([
        'h1',
        'h5',
        'h11',
        'h23',
        'h30',
        'd3',
        'd6',
      ]);
      const last = digestWindow('last', new Date(now));
      expect(await listEntriesBetween(B, cid, last.from, last.to)).toEqual([]);
      expect(texts(await listEntriesBetween(B, cid, week.from, week.to, 2))).toEqual(['h1', 'h5']);
      // a window older than every entry
      expect(
        await listEntriesBetween(A, cid, new Date(now - 30 * DAY), new Date(now - 20 * DAY)),
      ).toEqual([]);
    },
    LONG,
  );

  it(
    'a non-member is denied with a plain-English error',
    async () => {
      const day = handoffWindow(24, null, new Date(now));
      const err: unknown = await listEntriesBetween(X, cid, day.from, day.to).catch(
        (e: unknown) => e,
      );
      expect(err).toBeInstanceOf(DataError);
      expect((err as DataError).code).toBe('permission');
      expect((err as DataError).message).toBe(MESSAGES.notMember);
    },
    LONG,
  );
});
