/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** "1" enables the /bench route (F13). */
  readonly VITE_ENABLE_BENCH?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
