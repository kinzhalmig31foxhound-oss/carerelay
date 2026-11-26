// Firebase web config — public values, not secrets (firebase.google.com/docs/projects/api-keys).
// API keys must be restricted in Google Cloud console (guide 8.7). Cloud Storage is not used.
// Which project the build talks to is chosen by VITE_FIREBASE_ENV ("dev" by default, "prod" for release).

export const firebaseConfigs = {
  prod: {
    apiKey: "AIzaSyBPgc0vtPS3HdJvUJVCYI7Q8smkHauIRY4",
    authDomain: "carerelay-hybrid-38729.firebaseapp.com",
    projectId: "carerelay-hybrid-38729",
    messagingSenderId: "595488997911",
    appId: "1:595488997911:web:fa12cbc622c6c45c579252",
  },
  dev: {
    apiKey: "AIzaSyDM1szU-IHLtfNC03afRdcxj4TIprzFUak",
    authDomain: "carerelay-dev-38729.firebaseapp.com",
    projectId: "carerelay-dev-38729",
    messagingSenderId: "498217756834",
    appId: "1:498217756834:web:ffe3a375f8e0b9445bcffb",
  },
} as const;

export type FirebaseEnv = keyof typeof firebaseConfigs;
