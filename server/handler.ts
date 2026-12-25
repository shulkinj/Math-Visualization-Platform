import { CLASS_HEADER } from "../src/core/classApi";
import type { IdentityProvider } from "./auth/provider";
import { sessions } from "./auth/sessions";
import { tenantData } from "./db/data";
import type { SqlDriver } from "./db/driver";
import { fail, redirect } from "./replies";
import { ROUTES } from "./routes";

export interface ServerSetup {
  /** Null while class mode isn't set up on this site. Everything else on the site still works. */
  db: SqlDriver | null;
  provider: IdentityProvider | null;
  now?: () => number;
}

/** Answers everything under `/api/` and `/auth/`, the same way whatever it runs on. */
export async function handleRequest(request: Request, setup: ServerSetup): Promise<Response> {
  const { pathname } = new URL(request.url);
  try {
    return await answer(request, pathname, setup);
  } catch {
    // Not logged: an error can carry a query's values.
    return pathname.startsWith("/auth/") ? redirect("/#/teach?problem=try-again") : fail("server");
  }
}

async function answer(request: Request, path: string, { db, provider, now = Date.now }: ServerSetup) {
  const route = ROUTES.find((r) => r.path === path && r.method === request.method);
  if (!route) return fail("not-found");
  if (request.method !== "GET" && !isFromOurPages(request)) return fail("not-allowed");
  if (!db || !provider) return path.startsWith("/auth/") ? redirect("/#/teach") : fail("not-set-up");

  const ready = { db, provider, now, sessions: sessions(db, provider, now) };
  if (route.who === "anyone") return route.run(request, ready);

  const session = await ready.sessions.current(request);
  if (!session) return fail("signed-out");
  if (session.role !== route.who) return fail("not-allowed");
  return route.run(tenantData(db, session), await ready.sessions.touch(request, session), request);
}

/** Browsers always send Origin with a request that changes something, and other sites can't add our header. */
const isFromOurPages = (request: Request) =>
  request.headers.get("origin") === new URL(request.url).origin && request.headers.has(CLASS_HEADER);
