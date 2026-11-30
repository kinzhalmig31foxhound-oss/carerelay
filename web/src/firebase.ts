// Firebase init (MASTER_GUIDE 11.2, 11.3, 8.5, 8.6, 8.8). Modular imports only (11.1).
//
// Two Firebase apps for the same project (30 Nov):
//  - the main app: Auth -> Firestore -> (async) Remote Config. No App Check here: those services do
//    not enforce it, and with App Check on this app the anonymous sign-in and every Firestore read
//    waited for the reCAPTCHA token, which took 7 to 90+ s for brand-new visitors (the app showed
//    "could not start").
//  - the AI app (AI_APP_NAME): App Check (reCAPTCHA Enterprise) first, then Firebase AI Logic,
//    which enforces App Check. Every AI request still carries an App Check token. warmAI() starts
//    it in the background right after sign-in, so the first cloud request rarely waits.
//
// This module is loaded with a dynamic import (see main.tsx) so the Firebase SDK stays out of the
// initial JS chunk (11.3 performance budget). Every symbol used here was checked against the
// installed firebase@13.4.0 typings and the official docs (see the P1-W2 report).

import { initializeApp, type FirebaseApp, type FirebaseOptions } from 'firebase/app';
import { initializeAppCheck, ReCaptchaEnterpriseProvider, type AppCheck } from 'firebase/app-check';
import {
  browserLocalPersistence,
  connectAuthEmulator,
  indexedDBLocalPersistence,
  initializeAuth,
  signInAnonymously,
  type Auth,
  type User,
} from 'firebase/auth';
import {
  connectFirestoreEmulator,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from 'firebase/firestore';
import type { RemoteConfig } from 'firebase/remote-config';
import type { AI } from 'firebase/ai';
import remoteConfigDefaultsJson from '../../shared/remote-config-defaults.json';
import {
  EMULATOR_HOST,
  EMULATOR_PORTS,
  selectFirebaseConfig,
  type SelectedConfig,
} from './firebase-config';

/** In-app Remote Config defaults (8.5). Same keys/values as firebase/remoteconfig.template.json. */
export const remoteConfigDefaults: Readonly<Record<string, string | number | boolean>> =
  remoteConfigDefaultsJson;

/** 12 h in release, 0 in debug (8.5). */
export const RC_FETCH_INTERVAL_RELEASE_MS = 12 * 60 * 60 * 1000;

export interface FirebaseServices {
  app: FirebaseApp;
  /** The project config, reused by the AI app. */
  options: FirebaseOptions;
  auth: Auth;
  db: Firestore;
  /** "emulator" | "dev" | "prod" */
  target: SelectedConfig['kind'];
}

let services: FirebaseServices | undefined;

/** Name of the second Firebase app that only Firebase AI Logic uses (same project and config). */
export const AI_APP_NAME = 'carerelay-ai';

export interface AIApp {
  app: FirebaseApp;
  /** null when App Check was skipped (emulators, or VITE_RECAPTCHA_KEY missing). */
  appCheck: AppCheck | null;
}
let aiApp: AIApp | undefined;
let remoteConfigPromise: Promise<RemoteConfig | null> | undefined;
let aiPromise: Promise<AI> | undefined;

function devWarn(message: string, error?: unknown) {
  if (import.meta.env.DEV) console.warn(`[firebase] ${message}`, ...(error ? [error] : []));
}

/** App Check (8.6), on the AI app only. Runs before Firebase AI Logic is created on that app. */
function startAppCheck(app: FirebaseApp, siteKey: string | undefined): AppCheck | null {
  if (!siteKey) {
    devWarn(
      'VITE_RECAPTCHA_KEY is not set; App Check is skipped. Enforced APIs will reject calls.',
    );
    return null;
  }
  // Debug provider for localhost only. The SDK prints the token in DevTools; it is never written
  // to any file by this app. Vite replaces import.meta.env.DEV with false in release builds.
  if (import.meta.env.DEV) self.FIREBASE_APPCHECK_DEBUG_TOKEN = true;
  return initializeAppCheck(app, {
    provider: new ReCaptchaEnterpriseProvider(siteKey),
    // Session tokens with auto refresh, not limited-use tokens (8.6: saves reCAPTCHA quota).
    isTokenAutoRefreshEnabled: true,
  });
}

/**
 * Initializes Firebase once and returns the services. Safe to call many times.
 * With VITE_USE_EMULATORS=1 it uses project demo-carerelay, connects the Auth (9099) and
 * Firestore (8080) emulators, and skips App Check (emulators do not check it).
 */
export function initFirebase(): FirebaseServices {
  if (services) return services;
  const env = import.meta.env;
  const selected = selectFirebaseConfig({
    firebaseEnv: env.VITE_FIREBASE_ENV,
    useEmulators: env.VITE_USE_EMULATORS,
  });
  const useEmulators = selected.kind === 'emulator';

  // 1. App (no App Check on this app: see the file header)
  const app = initializeApp(selected.options);

  // 2. Auth. initializeAuth without a popup/redirect resolver keeps that code out of the bundle;
  //    a later Google sign-in passes browserPopupRedirectResolver to signInWithPopup itself.
  const auth = initializeAuth(app, {
    persistence: [indexedDBLocalPersistence, browserLocalPersistence],
  });
  if (useEmulators) {
    connectAuthEmulator(auth, `http://${EMULATOR_HOST}:${EMULATOR_PORTS.auth}`, {
      disableWarnings: true,
    });
  }

  // 3. Firestore with multi-tab IndexedDB cache (11.1). Where IndexedDB is missing the SDK
  //    logs a warning and falls back to the memory cache.
  const db = initializeFirestore(app, {
    localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
  });
  if (useEmulators) connectFirestoreEmulator(db, EMULATOR_HOST, EMULATOR_PORTS.firestore);

  services = { app, options: selected.options, auth, db, target: selected.kind };
  return services;
}

/**
 * The AI app: a second Firebase app for the same project with App Check (reCAPTCHA Enterprise,
 * auto refresh) set up before anything else on it. Created once. With emulators, no App Check.
 */
export function initAIApp(): AIApp {
  if (aiApp) return aiApp;
  const { options, target } = initFirebase();
  const app = initializeApp(options, AI_APP_NAME);
  const appCheck = target === 'emulator' ? null : startAppCheck(app, import.meta.env.VITE_RECAPTCHA_KEY);
  aiApp = { app, appCheck };
  return aiApp;
}

/** Starts App Check for AI in the background (token fetched early), without creating AI yet. */
export function warmAI(): void {
  try {
    initAIApp();
  } catch (error) {
    devWarn('App Check for AI could not start; it will retry on the first AI request.', error);
  }
}

/** Returns the signed-in user, signing in anonymously first if needed (8.8). */
export async function ensureSignedIn(): Promise<User> {
  const { auth } = initFirebase();
  await auth.authStateReady();
  if (auth.currentUser) return auth.currentUser;
  const credential = await signInAnonymously(auth);
  return credential.user;
}

/**
 * Remote Config with in-app defaults (8.5). Resolves to null where the SDK is not supported
 * (no IndexedDB); callers then use `remoteConfigDefaults`. A failed fetch (offline, quota) keeps
 * the defaults. With emulators nothing is fetched: there is no Remote Config emulator and the
 * demo project must not reach Google servers.
 */
export function loadRemoteConfig(): Promise<RemoteConfig | null> {
  remoteConfigPromise ??= (async () => {
    const { app, target } = initFirebase();
    const rc = await import('firebase/remote-config');
    if (!(await rc.isSupported())) return null;
    const remoteConfig = rc.getRemoteConfig(app);
    remoteConfig.settings.minimumFetchIntervalMillis = import.meta.env.DEV
      ? 0
      : RC_FETCH_INTERVAL_RELEASE_MS;
    remoteConfig.defaultConfig = { ...remoteConfigDefaults };
    if (target !== 'emulator') {
      try {
        await rc.fetchAndActivate(remoteConfig);
      } catch (error) {
        devWarn('Remote Config fetch failed; using in-app defaults.', error);
      }
    }
    return remoteConfig;
  })().catch((error: unknown) => {
    devWarn('Remote Config unavailable; using in-app defaults.', error);
    remoteConfigPromise = undefined;
    return null;
  });
  return remoteConfigPromise;
}

/**
 * Firebase AI Logic instance (Gemini Developer API backend, 11.3), created on first call.
 * The firebase/ai module is code-split. No model is created or called here.
 */
export function loadAI(): Promise<AI> {
  aiPromise ??= import('firebase/ai')
    .then(({ getAI, GoogleAIBackend }) =>
      getAI(initAIApp().app, { backend: new GoogleAIBackend() }),
    )
    .catch((error: unknown) => {
      aiPromise = undefined; // allow a retry (e.g. chunk load failed while offline)
      throw error;
    });
  return aiPromise;
}
