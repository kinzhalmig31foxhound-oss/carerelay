// Data-layer context: which Firestore instance and which signed-in uid every call acts for.
// The app gets it from initFirebase() + ensureSignedIn() (anonymous sign-in, guide 8.8); tests pass
// their own (one Firestore instance per emulator user).
import type { Firestore } from 'firebase/firestore';
import type { DataError } from './errors';

export interface DataCtx {
  db: Firestore;
  uid: string;
}

/** Result of a write that is applied locally at once and synced later (works offline). */
export interface WriteResult {
  id: string;
  /** Resolves when the server accepted the write (null) or refused it (DataError). Never rejects. */
  synced: Promise<DataError | null>;
}

let ctxPromise: Promise<DataCtx> | undefined;

/**
 * App context: initFirebase() then ensureSignedIn() (anonymous if needed). Loaded with a dynamic
 * import so the Firebase SDK stays out of the initial chunk (11.3).
 */
export function getDataCtx(): Promise<DataCtx> {
  ctxPromise ??= import('../firebase')
    .then(async (fb) => {
      const { db } = fb.initFirebase();
      const user = await fb.ensureSignedIn();
      // App Check for AI runs on its own app; start it now in the background (never awaited).
      setTimeout(() => {
        fb.warmAI();
      }, 0);
      return { db, uid: user.uid };
    })
    .catch((error: unknown) => {
      ctxPromise = undefined; // allow retry (offline first start, chunk load failure)
      throw error;
    });
  return ctxPromise;
}
