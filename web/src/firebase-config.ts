// Firebase web config — public values, not secrets (firebase.google.com/docs/projects/api-keys).
// API keys must be restricted in Google Cloud console (guide 8.7). Cloud Storage is not used.
// Which project the build talks to is chosen by VITE_FIREBASE_ENV ("dev" by default, "prod" for release).

export const firebaseConfigs = {
  prod: {
    apiKey: 'AIzaSyBPgc0vtPS3HdJvUJVCYI7Q8smkHauIRY4',
    authDomain: 'carerelay-hybrid-38729.firebaseapp.com',
    projectId: 'carerelay-hybrid-38729',
    messagingSenderId: '595488997911',
    appId: '1:595488997911:web:fa12cbc622c6c45c579252',
  },
  dev: {
    apiKey: 'AIzaSyDM1szU-IHLtfNC03afRdcxj4TIprzFUak',
    authDomain: 'carerelay-dev-38729.firebaseapp.com',
    projectId: 'carerelay-dev-38729',
    messagingSenderId: '498217756834',
    appId: '1:498217756834:web:ffe3a375f8e0b9445bcffb',
  },
} as const;

export type FirebaseEnv = keyof typeof firebaseConfigs;

/** Offline project used with the local emulators. The `demo-` prefix means no real project can be reached. */
export const EMULATOR_PROJECT_ID = 'demo-carerelay';

export const emulatorConfig = {
  apiKey: 'demo-api-key',
  authDomain: `${EMULATOR_PROJECT_ID}.firebaseapp.com`,
  projectId: EMULATOR_PROJECT_ID,
  appId: '1:000000000000:web:0000000000000000000000',
} as const;

/** Emulator ports, same as firebase/firebase.json. */
export const EMULATOR_PORTS = { auth: 9099, firestore: 8080 } as const;
export const EMULATOR_HOST = '127.0.0.1';

export interface FirebaseEnvFlags {
  /** import.meta.env.VITE_FIREBASE_ENV: "dev" (default) or "prod". */
  firebaseEnv?: string | undefined;
  /** import.meta.env.VITE_USE_EMULATORS: "1" uses the local emulators and the demo project. */
  useEmulators?: string | undefined;
}

export type SelectedConfig =
  | { kind: 'emulator'; options: typeof emulatorConfig }
  | { kind: FirebaseEnv; options: (typeof firebaseConfigs)[FirebaseEnv] };

/**
 * Picks the config. Emulators win over VITE_FIREBASE_ENV so a test run can never reach a real project.
 * Anything other than exactly "prod" selects dev.
 */
export function selectFirebaseConfig(flags: FirebaseEnvFlags): SelectedConfig {
  if (flags.useEmulators === '1') return { kind: 'emulator', options: emulatorConfig };
  if (flags.firebaseEnv === 'prod') return { kind: 'prod', options: firebaseConfigs.prod };
  return { kind: 'dev', options: firebaseConfigs.dev };
}
