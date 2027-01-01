/** Only where class mode is set up (`npm run deploy:staging`), so guests elsewhere aren't sent to a dead end. */
export const CLASS_MODE =
  !import.meta.env.VITE_STANDALONE_ID && (import.meta.env.DEV || import.meta.env.VITE_CLASS_MODE === "1");

/** Only where there's a database to save a bug report in: `npm run deploy` sets this too. See docs/BUG_REPORTS.md. */
export const REPORTS = CLASS_MODE || (!import.meta.env.VITE_STANDALONE_ID && import.meta.env.VITE_REPORTS === "1");
