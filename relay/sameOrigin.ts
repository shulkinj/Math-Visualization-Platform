/** Only pages from this same address may use the relay, so other websites can't borrow it. */
export function isSameOrigin(origin: string | undefined | null, host: string | undefined | null): boolean {
  if (!origin) return true; // not a browser
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}
