import { CLASS_HEADER } from "../src/core/classApi";
import type { CardProvider } from "./auth/cards";
import type { IdentityProvider } from "./auth/provider";
import { clearUntil, sessions, untilCookie } from "./auth/sessions";
import type { SqlDriver } from "./db/driver";
import { reportData } from "./db/reports";
import { signInData } from "./db/signIn";
import { studentData } from "./db/student";
import { teacherData } from "./db/teacher";
import type { Limits } from "./limits";
import { fail, redirect, withCookies } from "./replies";
import { ROUTES, type Ask, type Ready } from "./routes";
import { readBody, Refused } from "./shape";

export interface ServerSetup {
  /** Null while class mode isn't set up on this site. Everything else on the site still works. */
  db: SqlDriver | null;
  /** How teachers sign in. */
  provider: IdentityProvider | null;
  /** How students sign in. Without it, there can be no classes. */
  cards?: CardProvider | null;
  limits?: Limits;
  /** Where a request came from. Used only to count sign-ins and bug reports for a minute, and never kept. */
  addressOf?: (request: Request) => string;
  now?: () => number;
}

/** Answers everything under `/api/` and `/auth/`, the same way whatever it runs on. */
export async function handleRequest(request: Request, setup: ServerSetup): Promise<Response> {
  const { pathname } = new URL(request.url);
  try {
    return await answer(request, pathname, setup);
  } catch (e) {
    if (e instanceof Refused) return fail(e.error);
    // Not logged: an error can carry a query's values.
    return pathname.startsWith("/auth/") ? redirect("/#/teach?problem=try-again") : fail("server");
  }
}

/** The route for a request, with the ids from its address. `:name` in a route's path stands for one. */
function findRoute(method: string, path: string) {
  const parts = path.split("/");
  for (const route of ROUTES) {
    const wanted = route.path.split("/");
    if (route.method !== method || wanted.length !== parts.length) continue;
    const ids: Record<string, string> = {};
    const fits = wanted.every((w, i) => {
      if (!w.startsWith(":")) return w === parts[i];
      ids[w.slice(1)] = parts[i];
      return /^[0-9a-f-]{36}$/.test(parts[i]);
    });
    if (fits) return { route, ids };
  }
  return null;
}

async function answer(request: Request, path: string, setup: ServerSetup) {
  const { db, provider, cards = null, limits, addressOf = () => "", now = Date.now } = setup;
  const found = findRoute(request.method, path);
  if (!found) return fail("not-found");
  if (request.method !== "GET" && !isFromOurPages(request)) return fail("not-allowed");
  const { route, ids } = found;
  const at = now();
  const limit: Ready["limit"] = async (what, key) => {
    if (limits && !(await limits.allow(what, key))) throw new Refused("slow-down");
  };
  const ask: Ask = { request, ids, now: at, body: (shape) => readBody(request, shape) };
  if (db && route.who === "guest") {
    await limit("report", addressOf(request));
    return route.run(reportData(db, at), ask);
  }
  if (!db || !provider || route.who === "guest")
    return path.startsWith("/auth/") ? redirect("/#/teach") : fail("not-set-up");

  const ready: Ready = {
    people: signInData(db),
    provider,
    get cards() {
      if (!cards) throw new Refused("not-set-up");
      return cards;
    },
    sessions: sessions(db, cards ? [provider, cards] : [provider], now),
    limit,
    address: addressOf(request),
  };
  if (route.who === "anyone") return route.run(ask, ready);

  const session = await ready.sessions.current(request);
  if (!session) return withCookies(fail("signed-out"), clearUntil(request));
  if (session.role !== route.who) return fail("not-allowed");
  const touched = await ready.sessions.touch(request, session);
  const answered = async () => {
    if (route.who === "teacher") return route.run(teacherData(db, session, at), ask, ready);
    if (route.method !== "GET") await ready.limit("work", session.userId);
    return route.run(studentData(db, session, at), ask, ready);
  };
  // The sign-in now lasts longer, so the page is told.
  return touched === session ? answered() : withCookies(await answered(), [untilCookie(touched)]);
}

/** Browsers always send Origin with a request that changes something, and other sites can't add our header. */
const isFromOurPages = (request: Request) =>
  request.headers.get("origin") === new URL(request.url).origin && request.headers.has(CLASS_HEADER);
