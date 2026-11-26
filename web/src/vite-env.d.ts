/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** "1" enables the /bench route (F13). */
  readonly VITE_ENABLE_BENCH?: string;
  /** "prod" selects the judges/production project; anything else (default) selects dev. */
  readonly VITE_FIREBASE_ENV?: string;
  /** "1" connects Auth (9099) + Firestore (8080) emulators and uses project demo-carerelay. */
  readonly VITE_USE_EMULATORS?: string;
  /** reCAPTCHA Enterprise site key (public). Missing = App Check is skipped. */
  readonly VITE_RECAPTCHA_KEY?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

// App Check debug provider flag (firebase.google.com/docs/app-check/web/debug-provider).
// Set to `true` only under import.meta.env.DEV; the SDK prints the generated token in DevTools.
// eslint-disable-next-line no-var
declare var FIREBASE_APPCHECK_DEBUG_TOKEN: boolean | string | undefined;
