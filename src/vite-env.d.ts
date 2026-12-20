/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Set by the standalone export build to the one visualization it contains. */
  readonly VITE_STANDALONE_ID?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
