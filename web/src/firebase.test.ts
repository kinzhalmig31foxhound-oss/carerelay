// Unit tests for firebase.ts with the SDK fully mocked: no network, no real project, no token.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import remoteConfigDefaultsJson from '../../shared/remote-config-defaults.json';

const calls: string[] = [];
const fakeApp = { name: '[DEFAULT]' };
const fakeAuth = {
  currentUser: null as null | { uid: string },
  authStateReady: vi.fn(() => Promise.resolve()),
};
const fakeRemoteConfig = {
  settings: { minimumFetchIntervalMillis: -1, fetchTimeoutMillis: 60000 },
  defaultConfig: {} as Record<string, unknown>,
};

const sdk = vi.hoisted(() => ({
  initializeApp: vi.fn(),
  initializeAppCheck: vi.fn(),
  ReCaptchaEnterpriseProvider: vi.fn(),
  initializeAuth: vi.fn(),
  connectAuthEmulator: vi.fn(),
  signInAnonymously: vi.fn(),
  initializeFirestore: vi.fn(),
  connectFirestoreEmulator: vi.fn(),
  persistentLocalCache: vi.fn(),
  persistentMultipleTabManager: vi.fn(),
  isSupported: vi.fn(),
  getRemoteConfig: vi.fn(),
  fetchAndActivate: vi.fn(),
  getAI: vi.fn(),
  GoogleAIBackend: vi.fn(),
}));

vi.mock('firebase/app', () => ({ initializeApp: sdk.initializeApp }));
vi.mock('firebase/app-check', () => ({
  initializeAppCheck: sdk.initializeAppCheck,
  ReCaptchaEnterpriseProvider: sdk.ReCaptchaEnterpriseProvider,
}));
vi.mock('firebase/auth', () => ({
  initializeAuth: sdk.initializeAuth,
  connectAuthEmulator: sdk.connectAuthEmulator,
  signInAnonymously: sdk.signInAnonymously,
  indexedDBLocalPersistence: 'indexedDBLocalPersistence',
  browserLocalPersistence: 'browserLocalPersistence',
}));
vi.mock('firebase/firestore', () => ({
  initializeFirestore: sdk.initializeFirestore,
  connectFirestoreEmulator: sdk.connectFirestoreEmulator,
  persistentLocalCache: sdk.persistentLocalCache,
  persistentMultipleTabManager: sdk.persistentMultipleTabManager,
}));
vi.mock('firebase/remote-config', () => ({
  isSupported: sdk.isSupported,
  getRemoteConfig: sdk.getRemoteConfig,
  fetchAndActivate: sdk.fetchAndActivate,
}));
vi.mock('firebase/ai', () => ({ getAI: sdk.getAI, GoogleAIBackend: sdk.GoogleAIBackend }));

function track<T>(name: string, result: T) {
  return () => {
    calls.push(name);
    return result;
  };
}

beforeEach(() => {
  vi.resetModules();
  calls.length = 0;
  fakeAuth.currentUser = null;
  fakeRemoteConfig.settings.minimumFetchIntervalMillis = -1;
  fakeRemoteConfig.defaultConfig = {};
  delete (globalThis as { FIREBASE_APPCHECK_DEBUG_TOKEN?: unknown }).FIREBASE_APPCHECK_DEBUG_TOKEN;

  sdk.initializeApp.mockImplementation(track('initializeApp', fakeApp));
  sdk.initializeAppCheck.mockImplementation(track('initializeAppCheck', { app: fakeApp }));
  sdk.ReCaptchaEnterpriseProvider.mockImplementation(function (this: unknown, key: string) {
    calls.push('ReCaptchaEnterpriseProvider');
    return { siteKey: key };
  });
  sdk.initializeAuth.mockImplementation(track('initializeAuth', fakeAuth));
  sdk.connectAuthEmulator.mockImplementation(track('connectAuthEmulator', undefined));
  sdk.signInAnonymously.mockImplementation(() => {
    calls.push('signInAnonymously');
    return Promise.resolve({ user: { uid: 'anon-1' } });
  });
  sdk.initializeFirestore.mockImplementation(track('initializeFirestore', { type: 'firestore' }));
  sdk.connectFirestoreEmulator.mockImplementation(track('connectFirestoreEmulator', undefined));
  sdk.persistentLocalCache.mockImplementation((settings: unknown) => ({
    kind: 'persistent',
    settings,
  }));
  sdk.persistentMultipleTabManager.mockImplementation(() => ({ kind: 'multiTab' }));
  sdk.isSupported.mockResolvedValue(true);
  sdk.getRemoteConfig.mockImplementation(track('getRemoteConfig', fakeRemoteConfig));
  sdk.fetchAndActivate.mockImplementation(() => {
    calls.push('fetchAndActivate');
    return Promise.resolve(true);
  });
  sdk.getAI.mockImplementation(track('getAI', { backend: 'google' }));
  sdk.GoogleAIBackend.mockImplementation(function () {
    calls.push('GoogleAIBackend');
    return { backendType: 'GOOGLE_AI' };
  });

  vi.stubEnv('VITE_USE_EMULATORS', '');
  vi.stubEnv('VITE_FIREBASE_ENV', '');
  vi.stubEnv('VITE_RECAPTCHA_KEY', 'test-site-key');
  vi.stubEnv('DEV', true);
});

afterEach(() => {
  vi.unstubAllEnvs();
  delete (globalThis as { FIREBASE_APPCHECK_DEBUG_TOKEN?: unknown }).FIREBASE_APPCHECK_DEBUG_TOKEN;
});

const load = () => import('./firebase');

describe('initFirebase (MASTER_GUIDE 11.3 init order)', () => {
  it('initializes App Check before Auth and Firestore, with reCAPTCHA Enterprise + auto refresh', async () => {
    const { initFirebase } = await load();
    const services = initFirebase();

    expect(calls).toEqual([
      'initializeApp',
      'ReCaptchaEnterpriseProvider',
      'initializeAppCheck',
      'initializeAuth',
      'initializeFirestore',
    ]);
    expect(sdk.ReCaptchaEnterpriseProvider).toHaveBeenCalledWith('test-site-key');
    expect(sdk.initializeAppCheck).toHaveBeenCalledWith(fakeApp, {
      provider: { siteKey: 'test-site-key' },
      isTokenAutoRefreshEnabled: true,
    });
    expect(services.appCheck).not.toBeNull();
    expect(services.target).toBe('dev');
  });

  it('uses the dev config by default and prod only when VITE_FIREBASE_ENV=prod', async () => {
    const { initFirebase } = await load();
    initFirebase();
    expect(sdk.initializeApp.mock.calls[0]?.[0]).toMatchObject({
      projectId: 'carerelay-dev-38729',
    });

    vi.resetModules();
    vi.stubEnv('VITE_FIREBASE_ENV', 'prod');
    const second = await load();
    expect(second.initFirebase().target).toBe('prod');
    expect(sdk.initializeApp.mock.calls[1]?.[0]).toMatchObject({
      projectId: 'carerelay-hybrid-38729',
    });
  });

  it('sets the App Check debug flag to true only in DEV, before initializeAppCheck', async () => {
    sdk.initializeAppCheck.mockImplementation(() => {
      calls.push(`initializeAppCheck(debug=${String(globalThis.FIREBASE_APPCHECK_DEBUG_TOKEN)})`);
      return {};
    });
    const { initFirebase } = await load();
    initFirebase();
    expect(calls).toContain('initializeAppCheck(debug=true)');
  });

  it('never sets the App Check debug flag outside DEV', async () => {
    vi.stubEnv('DEV', false);
    const { initFirebase } = await load();
    initFirebase();
    expect(sdk.initializeAppCheck).toHaveBeenCalledTimes(1);
    expect(globalThis.FIREBASE_APPCHECK_DEBUG_TOKEN).toBeUndefined();
  });

  it('skips App Check with a DEV-only warning when VITE_RECAPTCHA_KEY is missing, and does not crash', async () => {
    vi.stubEnv('VITE_RECAPTCHA_KEY', '');
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { initFirebase } = await load();
    const services = initFirebase();

    expect(services.appCheck).toBeNull();
    expect(sdk.initializeAppCheck).not.toHaveBeenCalled();
    expect(globalThis.FIREBASE_APPCHECK_DEBUG_TOKEN).toBeUndefined();
    expect(warn).toHaveBeenCalledTimes(1);
    expect(calls).toEqual(['initializeApp', 'initializeAuth', 'initializeFirestore']);
  });

  it('stays silent about a missing key outside DEV', async () => {
    vi.stubEnv('VITE_RECAPTCHA_KEY', '');
    vi.stubEnv('DEV', false);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { initFirebase } = await load();
    expect(initFirebase().appCheck).toBeNull();
    expect(warn).not.toHaveBeenCalled();
  });

  it('uses a multi-tab persistent local cache and IndexedDB auth persistence', async () => {
    const { initFirebase } = await load();
    initFirebase();
    expect(sdk.persistentMultipleTabManager).toHaveBeenCalledTimes(1);
    expect(sdk.persistentLocalCache).toHaveBeenCalledWith({ tabManager: { kind: 'multiTab' } });
    expect(sdk.initializeFirestore).toHaveBeenCalledWith(fakeApp, {
      localCache: { kind: 'persistent', settings: { tabManager: { kind: 'multiTab' } } },
    });
    expect(sdk.initializeAuth).toHaveBeenCalledWith(fakeApp, {
      persistence: ['indexedDBLocalPersistence', 'browserLocalPersistence'],
    });
  });

  it('is idempotent', async () => {
    const { initFirebase } = await load();
    expect(initFirebase()).toBe(initFirebase());
    expect(sdk.initializeApp).toHaveBeenCalledTimes(1);
  });

  it('VITE_USE_EMULATORS=1: demo project, emulators on 9099/8080, no App Check, even if prod is set', async () => {
    vi.stubEnv('VITE_USE_EMULATORS', '1');
    vi.stubEnv('VITE_FIREBASE_ENV', 'prod');
    const { initFirebase } = await load();
    const services = initFirebase();

    expect(services.target).toBe('emulator');
    expect(sdk.initializeApp.mock.calls[0]?.[0]).toMatchObject({ projectId: 'demo-carerelay' });
    expect(sdk.initializeAppCheck).not.toHaveBeenCalled();
    expect(sdk.connectAuthEmulator).toHaveBeenCalledWith(fakeAuth, 'http://127.0.0.1:9099', {
      disableWarnings: true,
    });
    expect(sdk.connectFirestoreEmulator).toHaveBeenCalledWith(
      { type: 'firestore' },
      '127.0.0.1',
      8080,
    );
    expect(calls).toEqual([
      'initializeApp',
      'initializeAuth',
      'connectAuthEmulator',
      'initializeFirestore',
      'connectFirestoreEmulator',
    ]);
  });

  it('does not connect emulators for real projects', async () => {
    const { initFirebase } = await load();
    initFirebase();
    expect(sdk.connectAuthEmulator).not.toHaveBeenCalled();
    expect(sdk.connectFirestoreEmulator).not.toHaveBeenCalled();
  });
});

describe('ensureSignedIn (8.8 anonymous start)', () => {
  it('signs in anonymously when nobody is signed in', async () => {
    const { ensureSignedIn } = await load();
    const user = await ensureSignedIn();
    expect(user.uid).toBe('anon-1');
    expect(fakeAuth.authStateReady).toHaveBeenCalled();
    expect(sdk.signInAnonymously).toHaveBeenCalledWith(fakeAuth);
  });

  it('keeps the existing user (same uid) and does not sign in again', async () => {
    fakeAuth.currentUser = { uid: 'existing' };
    const { ensureSignedIn } = await load();
    expect((await ensureSignedIn()).uid).toBe('existing');
    expect(sdk.signInAnonymously).not.toHaveBeenCalled();
  });
});

describe('loadRemoteConfig (8.5)', () => {
  it('sets in-app defaults from shared/remote-config-defaults.json and interval 0 in DEV, then fetches', async () => {
    const { loadRemoteConfig } = await load();
    const rc = await loadRemoteConfig();
    expect(rc).toBe(fakeRemoteConfig);
    expect(fakeRemoteConfig.defaultConfig).toEqual(remoteConfigDefaultsJson);
    expect(fakeRemoteConfig.settings.minimumFetchIntervalMillis).toBe(0);
    expect(calls.indexOf('initializeAppCheck')).toBeLessThan(calls.indexOf('getRemoteConfig'));
    expect(calls.at(-1)).toBe('fetchAndActivate');
  });

  it('uses a 12 h minimum fetch interval outside DEV', async () => {
    vi.stubEnv('DEV', false);
    const { loadRemoteConfig } = await load();
    await loadRemoteConfig();
    expect(fakeRemoteConfig.settings.minimumFetchIntervalMillis).toBe(43_200_000);
  });

  it('keeps defaults when the fetch fails (offline)', async () => {
    sdk.fetchAndActivate.mockRejectedValue(new Error('offline'));
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { loadRemoteConfig } = await load();
    const rc = await loadRemoteConfig();
    expect(rc?.defaultConfig).toEqual(remoteConfigDefaultsJson);
  });

  it('returns null when Remote Config is not supported', async () => {
    sdk.isSupported.mockResolvedValue(false);
    const { loadRemoteConfig } = await load();
    expect(await loadRemoteConfig()).toBeNull();
    expect(sdk.getRemoteConfig).not.toHaveBeenCalled();
  });

  it('never fetches with emulators (no Remote Config emulator, demo project)', async () => {
    vi.stubEnv('VITE_USE_EMULATORS', '1');
    const { loadRemoteConfig } = await load();
    expect(await loadRemoteConfig()).toBe(fakeRemoteConfig);
    expect(sdk.fetchAndActivate).not.toHaveBeenCalled();
  });
});

describe('loadAI (11.3)', () => {
  it('is lazy: importing firebase.ts or initFirebase() does not create the AI instance', async () => {
    const { initFirebase } = await load();
    initFirebase();
    expect(sdk.getAI).not.toHaveBeenCalled();
  });

  it('creates getAI(app, { backend: new GoogleAIBackend() }) after App Check, once', async () => {
    const { loadAI } = await load();
    const [a, b] = await Promise.all([loadAI(), loadAI()]);
    expect(a).toBe(b);
    expect(sdk.getAI).toHaveBeenCalledTimes(1);
    expect(sdk.getAI).toHaveBeenCalledWith(fakeApp, { backend: { backendType: 'GOOGLE_AI' } });
    expect(calls.indexOf('initializeAppCheck')).toBeLessThan(calls.indexOf('getAI'));
  });
});
