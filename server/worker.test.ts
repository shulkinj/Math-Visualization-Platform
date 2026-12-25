import { describe, expect, it } from "vitest";
import { CLASS_HEADER } from "../src/core/classApi";
import { ACCESS_HEADER } from "./auth/access";
import { SECURITY_HEADERS } from "./headers";

/** The same server on Cloudflare's runtime with a real D1 database. `npm run test:worker` sets this. */
const site = process.env.WORKER_CLASS;

describe.runIf(site)("class mode on the Cloudflare Worker", () => {
  const ask = (path: string, init: RequestInit = {}) => fetch(site + path, { redirect: "manual", ...init });
  const signIn = (email: string) => ask(`/auth/teacher?as=${email}`);

  it("has a working, empty database", async () => {
    expect(await (await ask("/api/health")).json()).toEqual({ ok: true });
  });

  it("signs the teacher in and out", async () => {
    const reply = await signIn("teacher@example.com");
    expect(reply.headers.get("location")).toBe("/#/teach");
    const cookie = reply.headers.get("set-cookie")!.split(";")[0];
    const workspace = () => ask("/api/teach/workspace", { headers: { cookie } });
    expect((await workspace()).status).toBe(200);

    const out = { method: "POST", headers: { cookie, origin: site!, [CLASS_HEADER]: "1" } };
    expect(
      (await ask("/api/sign-out", { ...out, headers: { ...out.headers, origin: "https://evil.example" } })).status,
    ).toBe(403);
    expect((await ask("/api/sign-out", out)).status).toBe(200);
    expect((await workspace()).status).toBe(401);
  });

  it("refuses someone else, and a made-up token", async () => {
    const stranger = await signIn("someone-else@example.com");
    expect(stranger.headers.get("location")).toBe("/#/teach?problem=not-allowed");
    const worker = process.env.WORKER_RELAY!.replace("ws", "http");
    const forged = await fetch(`${worker}/auth/teacher`, { redirect: "manual", headers: { [ACCESS_HEADER]: "a.b.c" } });
    expect(forged.headers.get("location")).toBe("/#/teach?problem=not-allowed");
  });

  it.each([
    ["/teach", "/#/teach"],
    ["/play/ABCD", "/#/play/ABCD"],
    ["/v/flip-quest?s=N4Ig", "/#/v/flip-quest?s=N4Ig"],
  ])("sends %s, typed without the #, to the right page", async (typed, page) => {
    expect((await ask(typed)).headers.get("location")).toBe(page);
  });

  it.each(["/", "/api/health", "/api/nope", "/relay/nope", "/no-such-file"])(
    "sends security headers with %s",
    async (path) => {
      const { headers } = await ask(path);
      for (const [name, value] of Object.entries(SECURITY_HEADERS)) expect(headers.get(name), name).toBe(value);
    },
  );
});
