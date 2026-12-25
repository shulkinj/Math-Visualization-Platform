import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT, type JWTPayload } from "jose";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { CLASS_HEADER } from "../src/core/classApi";
import { ACCESS_HEADER, accessProvider } from "./auth/access";
import { COOKIE, LIFETIME } from "./auth/sessions";
import { sha256Hex } from "./auth/secrets";
import { signInData, tenantData } from "./db/data";
import { handleRequest, type ServerSetup } from "./handler";
import { ROUTES } from "./routes";
import { memoryDatabase } from "./testing/nodeSqlite";

const SITE = "https://math.example";
const TEAM = "https://team.example";
const MINUTE = 60_000;
let sign: (
  claims: JWTPayload,
  options?: { aud?: string; iss?: string; exp?: number; forged?: boolean },
) => Promise<string>;
let keys: ReturnType<typeof createLocalJWKSet>;

beforeAll(async () => {
  const [real, other] = await Promise.all([generateKeyPair("RS256"), generateKeyPair("RS256")]);
  keys = createLocalJWKSet({ keys: [{ ...(await exportJWK(real.publicKey)), kid: "k", alg: "RS256" }] });
  sign = (claims, { aud = "app", iss = TEAM, exp = Math.floor(Date.now() / 1000) + 600, forged } = {}) =>
    new SignJWT(claims)
      .setProtectedHeader({ alg: "RS256", kid: "k" })
      .setIssuer(iss)
      .setAudience(aud)
      .setExpirationTime(exp)
      .sign(forged ? other.privateKey : real.privateKey);
});

let now: number;
let database: ReturnType<typeof memoryDatabase>;
let setup: ServerSetup;
const providerFor = (allowedEmails: string[]) =>
  accessProvider({ teamDomain: `${TEAM}/`, audience: "app", allowedEmails, keys });

beforeEach(() => {
  now = Date.UTC(2027, 0, 11, 14);
  database = memoryDatabase();
  setup = { db: database.db, provider: providerFor(["ada@school.example", " Grace@School.example"]), now: () => now };
});

const send = (path: string, { method = "GET", cookie = "", headers = {} as Record<string, string> } = {}) =>
  handleRequest(new Request(SITE + path, { method, headers: { ...(cookie && { cookie }), ...headers } }), setup);

const OURS = { origin: SITE, [CLASS_HEADER]: "1" };
const cookieFrom = (r: Response) => r.headers.get("set-cookie")?.split(";")[0] ?? "";

async function signIn(email = "ada@school.example", cookie = "") {
  const reply = await send("/auth/teacher", { cookie, headers: { [ACCESS_HEADER]: await sign({ email }) } });
  expect(reply.headers.get("location")).toBe("/#/teach");
  return cookieFrom(reply);
}
const roleOf = async (cookie: string) => (await (await send("/api/session", { cookie })).json()).role;
const workspaceOf = async (cookie: string) => (await (await send("/api/teach/workspace", { cookie })).json()).id;

describe("teacher sign-in", () => {
  it("lets in a listed teacher, and gives them the same workspace each time", async () => {
    const first = await workspaceOf(await signIn());
    expect(first).toMatch(/^[0-9a-f-]{36}$/);
    expect(await workspaceOf(await signIn("ADA@school.example"))).toBe(first);
  });

  it("gives each teacher their own workspace", async () => {
    expect(await workspaceOf(await signIn())).not.toBe(await workspaceOf(await signIn("grace@school.example")));
  });

  it("makes one workspace when two first sign-ins arrive together", async () => {
    await Promise.all([signIn(), signIn(), signIn()]);
    expect(database.raw.prepare("SELECT count(*) AS n FROM tenants").get()).toEqual({ n: 1 });
  });

  it("refuses everyone else", async () => {
    const email = "ada@school.example";
    const hour = 3600;
    const tokens: Record<string, string | null> = {
      "no token": null,
      nonsense: "abc.def.ghi",
      "someone not listed": await sign({ email: "eve@school.example" }),
      "a forged signature": await sign({ email }, { forged: true }),
      "a token for another app": await sign({ email }, { aud: "other" }),
      "another team's token": await sign({ email }, { iss: "https://evil.example" }),
      "an expired token": await sign({ email }, { exp: Math.floor(Date.now() / 1000) - hour }),
      "no email": await sign({}),
      "an email that isn't text": await sign({ email: [email] }),
    };
    for (const [what, token] of Object.entries(tokens)) {
      const reply = await send("/auth/teacher", { headers: token ? { [ACCESS_HEADER]: token } : {} });
      expect(reply.headers.get("location"), what).toBe("/#/teach?problem=not-allowed");
      expect(reply.headers.get("set-cookie"), what).toBeNull();
    }
    expect(database.raw.prepare("SELECT count(*) AS n FROM users").get()).toEqual({ n: 0 });
  });

  it("says to try again when the keys can't be fetched", async () => {
    const broken = () => Promise.reject(new Error("no network"));
    setup.provider = accessProvider({
      teamDomain: TEAM,
      audience: "app",
      allowedEmails: ["ada@school.example"],
      keys: broken,
    });
    const reply = await send("/auth/teacher", {
      headers: { [ACCESS_HEADER]: await sign({ email: "ada@school.example" }) },
    });
    expect(reply.headers.get("location")).toBe("/#/teach?problem=try-again");
  });

  it("ends the sessions of a teacher taken off the list", async () => {
    const cookie = await signIn();
    setup.provider = providerFor(["grace@school.example"]);
    expect(await roleOf(cookie)).toBeNull();
    expect((await send("/api/teach/workspace", { cookie })).status).toBe(401);
  });

  it("stores no email address and no usable token", async () => {
    const cookie = await signIn();
    const stored = JSON.stringify(
      ["tenants", "users", "identities", "sessions"].map((t) => database.raw.prepare(`SELECT * FROM ${t}`).all()),
    );
    expect(stored).not.toMatch(/ada|school|@/i);
    expect(stored).not.toContain(cookie.split("=")[1]);
  });
});

describe("sessions", () => {
  it("uses a cookie scripts can't read and other sites can't send", async () => {
    const reply = await send("/auth/teacher", {
      headers: { [ACCESS_HEADER]: await sign({ email: "ada@school.example" }) },
    });
    expect(reply.headers.get("set-cookie")).toMatch(
      new RegExp(`^${COOKIE}=[0-9a-f]{64}; Path=/; Secure; HttpOnly; SameSite=Lax$`),
    );
  });

  it("end after 30 minutes of nothing, though checking the session doesn't count as something", async () => {
    const cookie = await signIn();
    now += 29 * MINUTE;
    expect(await roleOf(cookie)).toBe("teacher");
    now += MINUTE;
    expect(await roleOf(cookie)).toBeNull();
  });

  it("carry on while in use, but never past 8 hours", async () => {
    const cookie = await signIn();
    const start = now;
    while (now + 20 * MINUTE < start + LIFETIME.teacher.most) {
      now += 20 * MINUTE;
      expect((await send("/api/teach/workspace", { cookie })).status).toBe(200);
    }
    now = start + LIFETIME.teacher.most;
    expect((await send("/api/teach/workspace", { cookie })).status).toBe(401);
  });

  it("get a new token at each sign-in, and the old one stops working", async () => {
    const old = await signIn();
    const fresh = await signIn("ada@school.example", old);
    expect(fresh).not.toBe(old);
    expect([await roleOf(old), await roleOf(fresh)]).toEqual([null, "teacher"]);
  });

  it("end on the server at sign-out, and the browser forgets the cookie", async () => {
    const cookie = await signIn();
    const reply = await send("/api/sign-out", { method: "POST", cookie, headers: OURS });
    expect(await reply.json()).toEqual({ next: `${TEAM}/cdn-cgi/access/logout` });
    expect(reply.headers.get("set-cookie")).toContain("Max-Age=0");
    expect(await roleOf(cookie)).toBeNull();
  });

  it("ignore cookies that aren't ours", async () => {
    for (const cookie of [`${COOKIE}=`, `${COOKIE}=' OR 1=1`, `${COOKIE}=${"0".repeat(64)}`, "x=y"])
      expect(await roleOf(cookie)).toBeNull();
  });
});

describe("every route", () => {
  /** Who can use each one. A new route fails here until someone decides. */
  it("is on this list", () =>
    expect(ROUTES.map((r) => `${r.method} ${r.path} (${r.who})`)).toEqual([
      "GET /api/health (anyone)",
      "GET /api/session (anyone)",
      "POST /api/sign-out (anyone)",
      "GET /auth/teacher (anyone)",
      "GET /api/teach/workspace (teacher)",
    ]));

  const guarded = ROUTES.filter((r) => r.who !== "anyone");

  it.each(guarded)("$method $path refuses someone signed out", async ({ method, path }) => {
    expect((await send(path, { method, headers: OURS })).status).toBe(401);
  });

  it.each(guarded)("$method $path refuses a student", async ({ method, path }) => {
    const cookie = await signIn();
    database.raw.exec("UPDATE users SET role = 'student'");
    expect((await send(path, { method, cookie, headers: OURS })).status).toBe(403);
  });

  it.each(ROUTES.filter((r) => r.method !== "GET"))(
    "$method $path refuses other websites",
    async ({ method, path }) => {
      const cookie = await signIn();
      for (const headers of [
        {},
        { origin: SITE },
        { [CLASS_HEADER]: "1" },
        { ...OURS, origin: "https://evil.example" },
      ])
        expect((await send(path, { method, cookie, headers: headers as Record<string, string> })).status).toBe(403);
      expect(await roleOf(cookie)).toBe("teacher");
    },
  );

  it.each(ROUTES)("$method $path is never kept in a cache", async ({ method, path }) => {
    expect((await send(path, { method, headers: OURS })).headers.get("cache-control")).toBe("no-store");
  });

  it("answers nothing else", async () => {
    for (const [method, path] of [
      ["GET", "/api/nope"],
      ["GET", "/api/"],
      ["DELETE", "/api/session"],
      ["POST", "/api/health"],
    ])
      expect((await send(path, { method, headers: OURS })).status).toBe(404);
  });

  it("says so when class mode isn't set up", async () => {
    for (const missing of [{ db: null }, { provider: null }]) {
      const off = { ...setup, ...missing };
      const ask = (path: string) => handleRequest(new Request(SITE + path), off);
      expect((await ask("/api/health")).status).toBe(503);
      expect(await (await ask("/api/teach/workspace")).json()).toEqual({ error: "not-set-up" });
      expect((await ask("/auth/teacher")).headers.get("location")).toBe("/#/teach");
    }
  });

  it("gives away nothing when the database fails", async () => {
    setup.db = { all: () => Promise.reject(new Error("secret detail")), write: () => Promise.reject(new Error("x")) };
    const reply = await send("/api/health");
    expect([reply.status, await reply.text()]).toEqual([500, '{"error":"server"}']);
  });
});

it("keeps each workspace's data apart", async () => {
  const data = signInData(database.db);
  const [a, b] = [await data.findOrAddTeacher("p", "a", now), await data.findOrAddTeacher("p", "b", now)];
  expect((await tenantData(database.db, a).workspace())?.id).toBe(a.tenantId);
  expect((await tenantData(database.db, b).workspace())?.id).toBe(b.tenantId);
  expect(a.tenantId).not.toBe(b.tenantId);
});

it("hashes the way everyone else does", async () => {
  expect(await sha256Hex("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
});
