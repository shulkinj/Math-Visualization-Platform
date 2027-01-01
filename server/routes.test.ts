import { describe, expect, it } from "vitest";
import { CLASS_HEADER, type ClassDetail } from "../src/core/classApi";
import { ROUTES } from "./routes";
import { deed, homework, START, testSite } from "./testing/site";

/** A class with work in it, another teacher, a student in another class, and a whole other workspace. */
async function world() {
  const site = testSite();
  const ada = await site.teacher("ada");
  const mine = await site.classOf(ada, 3);
  const assignment = await site.assign(ada, [mine.id]);
  const student = await site.student(mine.cards[0].code);
  const classmate = await site.student(mine.cards[1].code);
  const set = await site.open(student, assignment);
  await site.ok(`/api/class/sets/${set.id}/deeds`, student, { deeds: [deed(set, 0)] });

  await site.ok("/api/class/nickname", student, { nickname: "Nova" });

  const other = await site.classOf(ada, 2, "Period 5");
  const otherClass = await site.student(other.cards[0].code);
  const eve = await site.teacher("eve");
  const eves = await site.classOf(eve, 2, "Eve's class");
  const otherSchool = await site.student(eves.cards[0].code);
  // Works in the same place as Ada, but doesn't teach this class.
  const bob = await site.teacher("bob");
  site.raw
    .prepare("UPDATE identities SET tenant_id = (SELECT tenant_id FROM classes WHERE id = ?) WHERE subject = 'bob'")
    .run(mine.id);
  site.raw
    .prepare(
      "UPDATE users SET tenant_id = (SELECT tenant_id FROM classes WHERE id = ?) WHERE id = (SELECT user_id FROM identities WHERE subject = 'bob')",
    )
    .run(mine.id);
  site.raw.exec("UPDATE sessions SET tenant_id = (SELECT tenant_id FROM users WHERE id = user_id)");
  const people = { ada, bob, eve, student, classmate, otherClass, otherSchool };
  return { site, mine, assignment, set, eves, people };
}
type World = Awaited<ReturnType<typeof world>>;

const override = { excused: false, dueAt: null, score: null, restart: false };
const settings = { label: "Period 3", gradebook: "points", yearEnd: START + 1e10 };
const { classes: _, activity: _a, settings: _s, sameForAll: _f, ...edit } = homework([]);

/** A request each route would accept from the right person. Every route must be here, so a new one fails until it is. */
const GOOD: Record<string, (w: World) => { path: string; body?: unknown }> = {
  "GET /api/class/home": () => ({ path: "/api/class/home" }),
  "POST /api/class/assignments/:assignment/set": (w) => ({
    path: `/api/class/assignments/${w.assignment}/set`,
    body: { kind: "required" },
  }),
  "POST /api/class/practice": () => ({
    path: "/api/class/practice",
    body: { activity: "flip-quest", mode: null, level: 1 },
  }),
  "POST /api/class/sets/:set/deeds": (w) => ({
    path: `/api/class/sets/${w.set.id}/deeds`,
    body: { deeds: [deed(w.set, 1)] },
  }),
  "POST /api/class/nickname": () => ({ path: "/api/class/nickname", body: { nickname: "Comet" } }),
  "GET /api/teach/workspace": () => ({ path: "/api/teach/workspace" }),
  "POST /api/teach/classes": () => ({ path: "/api/teach/classes", body: settings }),
  "GET /api/teach/classes/:class": (w) => ({ path: `/api/teach/classes/${w.mine.id}` }),
  "POST /api/teach/classes/:class": (w) => ({ path: `/api/teach/classes/${w.mine.id}`, body: settings }),
  "POST /api/teach/classes/:class/seats": (w) => ({
    path: `/api/teach/classes/${w.mine.id}/seats`,
    body: { count: 1 },
  }),
  "POST /api/teach/classes/:class/cards": (w) => ({
    path: `/api/teach/classes/${w.mine.id}/cards`,
    body: { seats: [w.mine.seats[2].id] },
  }),
  "POST /api/teach/classes/:class/order": (w) => ({
    path: `/api/teach/classes/${w.mine.id}/order`,
    body: { seats: w.mine.seats.map((s) => s.id).reverse() },
  }),
  "POST /api/teach/classes/:class/nicknames": (w) => ({
    path: `/api/teach/classes/${w.mine.id}/nicknames`,
    body: { answers: [{ seat: w.mine.seats[0].id, nickname: "Nova", decision: "approve" }] },
  }),
  "POST /api/teach/classes/:class/export": (w) => ({
    path: `/api/teach/classes/${w.mine.id}/export`,
    body: { assignments: [w.assignment], after: null },
  }),
  "POST /api/teach/classes/:class/delete-seats": (w) => ({
    path: `/api/teach/classes/${w.mine.id}/delete-seats`,
    body: { seats: [w.mine.seats[2].id] },
  }),
  "POST /api/teach/classes/:class/delete": (w) => ({ path: `/api/teach/classes/${w.mine.id}/delete`, body: {} }),
  "POST /api/teach/delete-everything": () => ({ path: "/api/teach/delete-everything", body: {} }),
  "POST /api/teach/assignments": (w) => ({ path: "/api/teach/assignments", body: homework([w.mine.id]) }),
  "POST /api/teach/assignments/:assignment": (w) => ({ path: `/api/teach/assignments/${w.assignment}`, body: edit }),
  "POST /api/teach/assignments/:assignment/delete": (w) => ({
    path: `/api/teach/assignments/${w.assignment}/delete`,
    body: {},
  }),
  "GET /api/teach/assignments/:assignment/seats/:seat": (w) => ({
    path: `/api/teach/assignments/${w.assignment}/seats/${w.mine.seats[0].id}`,
  }),
  "POST /api/teach/assignments/:assignment/seats/:seat": (w) => ({
    path: `/api/teach/assignments/${w.assignment}/seats/${w.mine.seats[0].id}`,
    body: override,
  }),
};
const nameOf = (r: (typeof ROUTES)[number]) => `${r.method} ${r.path}`;
const guarded = ROUTES.filter((r) => r.who === "teacher" || r.who === "student").map((r) => ({
  name: nameOf(r),
  who: r.who,
  path: r.path,
}));

it("lists every route anyone can use, and tests every other one", () => {
  expect(ROUTES.filter((r) => r.who === "anyone").map(nameOf)).toEqual([
    "GET /api/health",
    "GET /api/session",
    "POST /api/sign-out",
    "GET /auth/teacher",
    "POST /api/class/sign-in",
  ]);
  expect(ROUTES.filter((r) => r.who === "guest").map(nameOf)).toEqual(["POST /api/report"]);
  expect(guarded.map((r) => r.name).sort()).toEqual(Object.keys(GOOD).sort());
});

describe.each(guarded)("$name", ({ name, who, path }) => {
  const dump = (w: World) =>
    JSON.stringify(
      [
        "classes",
        "enrollments",
        "identities",
        "assignments",
        "overrides",
        "practice_sets",
        "attempts",
        "users",
        "nicknames",
      ].map((t) => w.site.raw.prepare(`SELECT * FROM ${t} ORDER BY 1, 2`).all()),
    );

  it("works for the right person", async () => {
    const w = await world();
    const { path, body } = GOOD[name](w);
    const reply = await w.site.send(path, who === "teacher" ? w.people.ada : w.people.student, body);
    expect(reply.status, await reply.clone().text()).toBe(200);
    expect(reply.headers.get("cache-control")).toBe("no-store");
  });

  it("refuses everyone else, and changes nothing", async () => {
    const w = await world();
    const before = dump(w);
    const { path: address, body } = GOOD[name](w);
    const status = async (cookie: string) => (await w.site.send(address, cookie, body)).status;
    expect(await status(""), "signed out").toBe(401);
    expect(await status(`__Host-class=${"0".repeat(64)}`), "made-up session").toBe(401);
    if (who === "teacher") {
      for (const s of ["student", "classmate", "otherSchool"] as const) expect(await status(w.people[s]), s).toBe(403);
      // Both have classes of their own, so anything about this one doesn't exist for them.
      if (path.includes(":") || name === "POST /api/teach/assignments")
        for (const t of ["bob", "eve"] as const) expect(await status(w.people[t]), t).toBe(404);
    } else {
      for (const t of ["ada", "eve"] as const) expect(await status(w.people[t]), t).toBe(403);
      if (path.includes(":set")) expect(await status(w.people.classmate), "classmate").toBe(404);
      if (path.includes(":"))
        for (const s of ["otherClass", "otherSchool"] as const) expect(await status(w.people[s]), s).toBe(404);
    }
    expect(dump(w)).toBe(before);
  });

  it("refuses other websites", async () => {
    const w = await world();
    const { path, body } = GOOD[name](w);
    if (body === undefined) return;
    const cookie = who === "teacher" ? w.people.ada : w.people.student;
    const before = dump(w);
    for (const headers of [{ origin: "https://evil.example" }, { [CLASS_HEADER]: "", origin: "null" }])
      expect((await w.site.send(path, cookie, body, headers as Record<string, string>)).status).toBe(403);
    expect(dump(w)).toBe(before);
  });

  it("refuses a name, or anything else it didn't ask for", async () => {
    const w = await world();
    const { path, body } = GOOD[name](w);
    if (body === undefined || Object.keys(body as object).length === 0) return;
    const cookie = who === "teacher" ? w.people.ada : w.people.student;
    const before = dump(w);
    expect((await w.site.send(path, cookie, { ...(body as object), name: "Wilhelmina" })).status).toBe(400);
    for (const wrong of [null, [], "x", 3, {}]) expect((await w.site.send(path, cookie, wrong)).status).toBe(400);
    expect(dump(w)).toBe(before);
  });
});

describe("mixing in someone else's ids", () => {
  it("is refused, wherever they go", async () => {
    const w = await world();
    const { ada } = w.people;
    const theirs = w.eves.seats[0].id;
    const tries: [string, unknown][] = [
      [`/api/teach/classes/${w.mine.id}/cards`, { seats: [theirs] }],
      [`/api/teach/classes/${w.mine.id}/delete-seats`, { seats: [w.mine.seats[0].id, theirs] }],
      [`/api/teach/classes/${w.mine.id}/order`, { seats: [theirs] }],
      [
        `/api/teach/classes/${w.mine.id}/nicknames`,
        { answers: [{ seat: theirs, nickname: "Nova", decision: "approve" }] },
      ],
      ["/api/teach/assignments", homework([w.mine.id, w.eves.id])],
      ["/api/teach/assignments", homework([w.mine.id], { targets: [{ seat: theirs, mode: "avoid", level: 1 }] })],
      [`/api/teach/assignments/${w.assignment}`, { ...edit, targets: [{ seat: theirs, mode: "avoid", level: 1 }] }],
      [`/api/teach/assignments/${w.assignment}/seats/${theirs}`, override],
    ];
    for (const [path, body] of tries) expect((await w.site.send(path, ada, body)).status, path).toBe(404);
    const { assignments } = await w.site.ok<ClassDetail>(`/api/teach/classes/${w.mine.id}`, ada);
    expect(assignments).toHaveLength(1);
  });

  it("can't reach a neighbour's work through an export", async () => {
    const w = await world();
    const page = await w.site.ok<{ sets: unknown[] }>(`/api/teach/classes/${w.eves.id}/export`, w.people.eve, {
      assignments: [w.assignment],
      after: null,
    });
    expect(page.sets).toEqual([]);
  });

  it("ignores ids that aren't ids", async () => {
    const w = await world();
    for (const path of ["/api/teach/classes/1", "/api/teach/classes/%27", `/api/teach/classes/${w.mine.id}'`])
      expect((await w.site.send(path, w.people.ada)).status).toBe(404);
  });
});

it("refuses a body that's far too big", async () => {
  const w = await world();
  const reply = await w.site.send("/api/class/sign-in", "", { code: "x".repeat(300_000) });
  expect(reply.status).toBe(400);
});
