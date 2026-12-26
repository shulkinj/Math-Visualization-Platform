import { signInData, type Role, type SignedIn, type StoredSession } from "../db/signIn";
import type { SqlDriver } from "../db/driver";
import type { IdentityProvider } from "./provider";
import { newToken, sha256Hex } from "./secrets";

const MINUTE = 60_000;

/** How long a sign-in lasts with nothing done, and at most. School computers are shared. */
export const LIFETIME: Record<Role, { idle: number; most: number }> = {
  teacher: { idle: 30 * MINUTE, most: 8 * 60 * MINUTE },
  student: { idle: 60 * MINUTE, most: 8 * 60 * MINUTE },
};
const LONGEST_IDLE = Math.max(...Object.values(LIFETIME).map((l) => l.idle));
/** Activity is saved at most this often, to write less. A session can end this much early, never late. */
const TOUCH_EVERY = MINUTE;

/** The browser accepts a `__Host-` cookie only if it's Secure and for this exact site. It ends with the browser. */
export const COOKIE = "__Host-class";
const ATTRIBUTES = "Path=/; Secure; HttpOnly; SameSite=Lax";
export const CLEAR_COOKIE = `${COOKIE}=; ${ATTRIBUTES}; Max-Age=0`;

function tokenIn(request: Request): string | null {
  for (const part of (request.headers.get("cookie") ?? "").split(";")) {
    const [name, value] = part.trim().split("=");
    if (name === COOKIE) return /^[0-9a-f]{64}$/.test(value ?? "") ? value : null;
  }
  return null;
}

export const endsAt = (s: StoredSession) =>
  Math.min(s.lastSeenAt + LIFETIME[s.role].idle, s.createdAt + LIFETIME[s.role].most);

export function sessions(db: SqlDriver, providers: readonly IdentityProvider[], now: () => number) {
  const data = signInData(db);
  return {
    /** Whoever sent this request, if their session is still good. */
    async current(request: Request): Promise<StoredSession | null> {
      const token = tokenIn(request);
      if (!token) return null;
      const session = await data.findSession(await sha256Hex(token));
      if (!session || endsAt(session) <= now()) return null;
      const provider = providers.find((p) => p.id === session.provider);
      if (!provider || !(await provider.stillAllowed(session.subject))) return null;
      return session;
    },

    /** Note that they're still here. Returns the session as it now stands. */
    async touch(request: Request, session: StoredSession): Promise<StoredSession> {
      const token = tokenIn(request);
      if (!token || now() - session.lastSeenAt < TOUCH_EVERY) return session;
      await data.touchSession(await sha256Hex(token), now());
      return { ...session, lastSeenAt: now() };
    },

    /** Always a new token, replacing any the browser already had. Returns the cookie to set. */
    async start(request: Request, who: SignedIn, provider: string, subject: string): Promise<string> {
      const token = newToken();
      const old = tokenIn(request);
      const at = now();
      await data.startSession(
        { ...who, provider, subject, createdAt: at, lastSeenAt: at },
        await sha256Hex(token),
        old && (await sha256Hex(old)),
        at - LONGEST_IDLE,
      );
      return `${COOKIE}=${token}; ${ATTRIBUTES}`;
    },

    async end(request: Request) {
      const token = tokenIn(request);
      if (token) await data.endSession(await sha256Hex(token));
    },
  };
}
