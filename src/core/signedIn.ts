/**
 * Whether this browser is signed in to class mode, read from a cookie and so without asking anyone. The cookie holds
 * only the kind of person and when the sign-in ends. It says nothing about who, and gives access to nothing: the real
 * one can't be read by scripts. Without it, pages contact nobody.
 */
export const UNTIL_COOKIE = "class-until";

export type SignedInAs = "student" | "teacher";

export const untilValue = (role: SignedInAs, endsAt: number) => `${role}.${endsAt}`;

/** Null when nobody is signed in, or the time is up. */
export function signedInAs(cookies: string, now: number): SignedInAs | null {
  const until = untilIn(cookies);
  return until && until.endsAt > now ? until.role : null;
}

export function untilIn(cookies: string): { role: SignedInAs; endsAt: number } | null {
  for (const part of cookies.split(";")) {
    const [name, value = ""] = part.trim().split("=");
    const found = name === UNTIL_COOKIE && /^(student|teacher)\.(\d{1,15})$/.exec(value);
    if (found) return { role: found[1] as SignedInAs, endsAt: Number(found[2]) };
  }
  return null;
}

/** Where this browser's tabs tell each other that someone signed in or out. */
export const SESSION_CHANNEL = "class-mode-session";
