import type { ClassSession, SignedOut } from "../src/core/classApi";
import type { IdentityProvider } from "./auth/provider";
import { CLEAR_COOKIE, endsAt, type sessions } from "./auth/sessions";
import { signInData, type TenantData, type StoredSession } from "./db/data";
import type { SqlDriver } from "./db/driver";
import { fail, json, redirect } from "./replies";

export interface Ready {
  db: SqlDriver;
  provider: IdentityProvider;
  sessions: ReturnType<typeof sessions>;
  now: () => number;
}

interface Open {
  method: "GET" | "POST";
  path: string;
  /** Anyone may ask. The route must be safe for someone who isn't signed in. */
  who: "anyone";
  run(request: Request, ready: Ready): Promise<Response>;
}
interface ForTeacher {
  method: "GET" | "POST";
  path: string;
  who: "teacher";
  /** Gets data for the teacher's own workspace only. */
  run(data: TenantData, session: StoredSession, request: Request): Promise<Response>;
}
export type Route = Open | ForTeacher;

/** Everything the server answers. Each route says who may use it, and anything not listed is refused. */
export const ROUTES: Route[] = [
  {
    method: "GET",
    path: "/api/health",
    who: "anyone",
    run: async (_, { db }) => json({ ok: await signInData(db).ready() }),
  },
  {
    // Doesn't count as activity, so a page left open can check without staying signed in.
    method: "GET",
    path: "/api/session",
    who: "anyone",
    run: async (request, ready) => {
      const session = await ready.sessions.current(request);
      return json<ClassSession>({ role: session?.role ?? null, endsAt: session && endsAt(session) });
    },
  },
  {
    method: "POST",
    path: "/api/sign-out",
    who: "anyone",
    run: async (request, ready) => {
      await ready.sessions.end(request);
      return json<SignedOut>({ next: ready.provider.signOutUrl ?? null }, 200, { "Set-Cookie": CLEAR_COOKIE });
    },
  },
  {
    // The one page behind Cloudflare Access. Reaching it means Access let them through.
    method: "GET",
    path: "/auth/teacher",
    who: "anyone",
    run: async (request, { db, provider, sessions, now }) => {
      const subject = await provider.identify(request);
      if (!subject) return redirect("/#/teach?problem=not-allowed");
      const teacher = await signInData(db).findOrAddTeacher(provider.id, subject, now());
      return redirect("/#/teach", { "Set-Cookie": await sessions.start(request, teacher, subject) });
    },
  },
  {
    method: "GET",
    path: "/api/teach/workspace",
    who: "teacher",
    run: async (data) => {
      const workspace = await data.workspace();
      return workspace ? json(workspace) : fail("not-found");
    },
  },
];
