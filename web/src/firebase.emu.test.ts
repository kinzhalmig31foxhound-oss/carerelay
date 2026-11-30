// @vitest-environment node
//
// Emulator integration test for P1-W2 (MASTER_GUIDE 8.4, 8.8; docs/CLIENT_WRITE_CONTRACT.md 1-2).
// Runs only when the Auth + Firestore emulators are up (firebase emulators:exec sets
// FIRESTORE_EMULATOR_HOST and FIREBASE_AUTH_EMULATOR_HOST). Otherwise the suite is skipped.
//
//   cd firebase
//   firebase emulators:exec --only firestore,auth --project demo-carerelay "npm --prefix ../web run test:emu"
//
// It always uses project demo-carerelay via VITE_USE_EMULATORS=1 and asserts that before any
// request, so it can never reach a real project. Node has no IndexedDB, so Firestore falls back to
// its memory cache here (SDK warning); the persistent multi-tab cache is covered by firebase.test.ts.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { deleteApp } from 'firebase/app';
import {
  collection,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  terminate,
  writeBatch,
  type Firestore,
} from 'firebase/firestore';
import type { FirebaseServices } from './firebase';

const emulatorsUp = Boolean(
  process.env.FIRESTORE_EMULATOR_HOST && process.env.FIREBASE_AUTH_EMULATOR_HOST,
);

function expectDenied(promise: Promise<unknown>) {
  return expect(promise).rejects.toMatchObject({ code: 'permission-denied' });
}

describe.skipIf(!emulatorsUp)('Firebase on emulators (P1-W2)', () => {
  let fb: FirebaseServices | undefined;
  let db: Firestore;
  let ensureSignedIn: typeof import('./firebase').ensureSignedIn;

  beforeAll(async () => {
    vi.stubEnv('VITE_USE_EMULATORS', '1');
    vi.stubEnv('VITE_RECAPTCHA_KEY', '');
    vi.spyOn(console, 'warn').mockImplementation(() => undefined); // memory-cache fallback notice
    const mod = await import('./firebase');
    ensureSignedIn = mod.ensureSignedIn;
    const services = mod.initFirebase();
    fb = services;
    db = services.db;
    // Safety: never talk to a real project from tests.
    expect(services.target).toBe('emulator');
    expect(services.app.options.projectId).toBe('demo-carerelay');
    expect(mod.initAIApp().appCheck).toBeNull(); // no App Check with emulators
  });

  afterAll(async () => {
    if (!fb) return;
    await terminate(fb.db);
    await deleteApp(fb.app);
    vi.unstubAllEnvs();
  });

  it('signs in anonymously and keeps the same uid on the next call', async () => {
    const user = await ensureSignedIn();
    expect(user.isAnonymous).toBe(true);
    expect(user.uid).toMatch(/^\w{10,}$/);
    expect((await ensureSignedIn()).uid).toBe(user.uid);
  });

  it('rules are live: a client-clock createdAt on users/{uid} is denied', async () => {
    const { uid } = await ensureSignedIn();
    await expectDenied(
      setDoc(doc(db, 'users', uid), { displayName: 'Sam', createdAt: new Date() }),
    );
  });

  it('creates and reads its own users/{uid} (contract 1)', async () => {
    const { uid } = await ensureSignedIn();
    await setDoc(doc(db, 'users', uid), { displayName: 'Sam', createdAt: serverTimestamp() });

    const snap = await getDoc(doc(db, 'users', uid));
    expect(snap.exists()).toBe(true);
    expect(snap.data()).toMatchObject({ displayName: 'Sam' });
    expect(snap.get('createdAt')).toHaveProperty('seconds');
  });

  it("cannot read another user's profile", async () => {
    await expectDenied(getDoc(doc(db, 'users', 'someone-else')));
  });

  it('creates a circle with the exact contract batch and reads it back (contract 2, 8.4)', async () => {
    const { uid } = await ensureSignedIn();
    const cid = doc(collection(db, 'circles')).id;
    const name = 'Mum care';
    const displayName = 'Sam';

    const batch = writeBatch(db);
    batch.set(doc(db, 'circles', cid), {
      name,
      recipientAlias: 'Mum',
      createdBy: uid,
      createdAt: serverTimestamp(),
      demo: false,
      schemaVersion: 1,
    });
    batch.set(doc(db, 'circles', cid, 'members', uid), {
      role: 'owner',
      displayName,
      joinedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'users', uid, 'memberships', cid), { circleId: cid, name, role: 'owner' });
    await batch.commit();

    const circle = await getDoc(doc(db, 'circles', cid));
    expect(circle.data()).toMatchObject({
      name,
      recipientAlias: 'Mum',
      createdBy: uid,
      demo: false,
      schemaVersion: 1,
    });
    const member = await getDoc(doc(db, 'circles', cid, 'members', uid));
    expect(member.data()).toMatchObject({ role: 'owner', displayName });
    const mirror = await getDoc(doc(db, 'users', uid, 'memberships', cid));
    expect(mirror.data()).toEqual({ circleId: cid, name, role: 'owner' });
  });
});
