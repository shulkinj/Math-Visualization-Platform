/** Only where class mode is set up (`npm run deploy:staging`), so guests elsewhere aren't sent to a dead end. */
export const CLASS_MODE =
  !import.meta.env.VITE_STANDALONE_ID && (import.meta.env.DEV || import.meta.env.VITE_CLASS_MODE === "1");
