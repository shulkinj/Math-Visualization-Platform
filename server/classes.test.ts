import { describe, expect, it } from "vitest";
import { readCardCode, showCardCode } from "../src/core/cardCode";
import type { Card, ClassDetail, StudentHome, Workspace } from "../src/core/classApi";
import { cardProvider } from "./auth/cards";
import { LIFETIME } from "./auth/sessions";
import { deleteExpired } from "./db/deleting";
import { DAY, deed, homework, START, testSite } from "./testing/site";

const TABLES =
  "students classes class_teachers enrollments assignments assignment_targets overrides practice_sets attempts nicknames";
const roleOf = async (site: ReturnType<typeof testSite>, cookie: string) =>
  (await site.ok<{ role: string | null }>("/api/session", cookie)).role;

describe("class cards", () => {
  it("sign in the seat they were made for, however they're typed", async () => {
    const site = testSite();
    const { cards } = await site.classOf(await site.teacher("ada"), 30);
    expect(new Set(cards.map((c) => c.code)).size).toBe(30);
    expect(cards.map((c) => c.seat)).toEqual(Array.from({ length: 30 }, (_, i) => i + 1));
    const { code } = cards[11];
    for (const typed of [
      code,
      showCardCode(code),
      ` ${showCardCode(code).toLowerCase()} `,
      code.replace(/(..)/g, "$1 "),
    ])
      expect(await site.ok<StudentHome>("/api/class/home", await site.student(typed))).toMatchObject({
        seat: 12,
        classLabel: "Period 2",
      });
  });

  it("are the only way in", async () => {
    const site = testSite();
    const { cards } = await site.classOf(await site.teacher("ada"), 1);
    const wrong = [
      cards[0].code.slice(1),
      `${cards[0].code}2`,
      "",
      "2222-2222-2222",
      "ada",
      "' OR 1=1 --",
      "0".repeat(12),
    ];
    for (const code of wrong) {
      const reply = await site.send("/api/class/sign-in", "", { code });
      expect([reply.status, await reply.json(), reply.headers.get("set-cookie")]).toEqual([
        403,
        { error: "wrong-code" },
        null,
      ]);
    }
  });

  it("aren't stored, and can't be worked out from what is", async () => {
    const site = testSite();
    const { cards } = await site.classOf(await site.teacher("ada"), 5);
    const stored = JSON.stringify(site.raw.prepare("SELECT * FROM identities").all());
    for (const { code } of cards) expect(stored).not.toContain(code);
    const [other, same] = [cardProvider("another key that is long enough too"), site.setup.cards!];
    expect(stored).toContain(await same.subjectOf(cards[0].code));
    expect(stored).not.toContain(await other.subjectOf(cards[0].code));
    expect(() => cardProvider("short")).toThrow();
  });

  it("stop working at once when replaced, and so does anyone signed in with one", async () => {
    const site = testSite();
    const ada = await site.teacher("ada");
    const { id, cards, seats } = await site.classOf(ada, 2);
    const [lost, neighbour] = [await site.student(cards[0].code), await site.student(cards[1].code)];
    const { cards: fresh } = await site.ok<{ cards: Card[] }>(`/api/teach/classes/${id}/cards`, ada, {
      seats: [seats[0].id],
    });
    expect(fresh).toEqual([{ seat: 1, code: expect.any(String) }]);
    expect((await site.send("/api/class/sign-in", "", { code: cards[0].code })).status).toBe(403);
    expect((await site.send("/api/class/home", lost)).status).toBe(401);
    expect((await site.send("/api/class/home", neighbour)).status).toBe(200);
    expect(await site.ok("/api/class/home", await site.student(fresh[0].code))).toMatchObject({ seat: 1 });
  });

  it("sign a teacher out of that browser, and a student stays in for an hour at most", async () => {
    const site = testSite();
    const ada = await site.teacher("ada");
    const { cards } = await site.classOf(ada, 1);
    const reply = await site.send("/api/class/sign-in", ada, { code: cards[0].code });
    const student = reply.headers.get("set-cookie")!.split(";")[0];
    expect([await roleOf(site, ada), await roleOf(site, student)]).toEqual([null, "student"]);
    site.clock.now += LIFETIME.student.idle;
    expect(await roleOf(site, student)).toBeNull();
  });

  it("sign out without going through the teacher's login service", async () => {
    const site = testSite();
    const { cards } = await site.classOf(await site.teacher("ada"), 1);
    const student = await site.student(cards[0].code);
    expect(await site.ok("/api/sign-out", student, {})).toEqual({ next: null });
    expect(await roleOf(site, student)).toBeNull();
  });

  it("can be slowed down, and need their key", async () => {
    let left = 2;
    const site = testSite({ limits: { allow: async (what) => what !== "sign-in" || left-- > 0 } });
    const statuses = [];
    for (let i = 0; i < 3; i++) statuses.push((await site.send("/api/class/sign-in", "", { code: "x" })).status);
    expect(statuses).toEqual([403, 403, 429]);

    const without = testSite({ cards: null });
    expect((await without.send("/api/class/sign-in", "", { code: "x" })).status).toBe(503);
    const ada = await without.teacher("ada");
    const { id } = await without.ok<{ id: string }>("/api/teach/classes", ada, {
      label: "P",
      gradebook: "done",
      yearEnd: START,
    });
    expect((await without.send(`/api/teach/classes/${id}/seats`, ada, { count: 1 })).status).toBe(503);
  });

  it("have codes that are easy to copy", () => {
    expect(readCardCode("abcd efgh jkmn")).toBe("ABCDEFGHJKMN");
    for (const wrong of ["ABCD-EFGH-JKM0", "ABCD-EFGH-JKML", "ABCD", "ABCD-EFGH-JKMN-P"])
      expect(readCardCode(wrong)).toBeNull();
  });
});

describe("classes", () => {
  it("keep the gradebook's order, and never use a seat number twice", async () => {
    const site = testSite();
    const ada = await site.teacher("ada");
    const { id, seats, detail } = await site.classOf(ada, 4);
    const [a, b, c, d] = seats.map((s) => s.id);
    await site.ok(`/api/teach/classes/${id}/order`, ada, { seats: [c, a, d, b] });
    expect((await detail()).seats.map((s) => s.number)).toEqual([3, 1, 4, 2]);
    expect((await site.send(`/api/teach/classes/${id}/order`, ada, { seats: [a, b] })).status).toBe(400);
    expect((await site.send(`/api/teach/classes/${id}/order`, ada, { seats: [a, a, b, c] })).status).toBe(404);

    await site.ok(`/api/teach/classes/${id}/delete-seats`, ada, { seats: [d] });
    const { cards } = await site.ok<{ cards: Card[] }>(`/api/teach/classes/${id}/seats`, ada, { count: 1 });
    expect(cards[0].seat).toBe(5);
    expect((await detail()).seats.map((s) => s.number)).toEqual([3, 1, 2, 5]);
  });

  it("have a sensible size", async () => {
    const site = testSite();
    const ada = await site.teacher("ada");
    const { id } = await site.classOf(ada, 60);
    expect((await site.send(`/api/teach/classes/${id}/seats`, ada, { count: 1 })).status).toBe(400);
  });
});

describe("deleting", () => {
  /** Two classes with work in every table. */
  async function full() {
    const site = testSite();
    const ada = await site.teacher("ada");
    const [one, two] = [await site.classOf(ada, 2, "One"), await site.classOf(ada, 2, "Two")];
    for (const c of [one, two]) {
      for (const [i, card] of c.cards.entries())
        await site.ok("/api/class/nickname", await site.student(card.code), { nickname: `Comet ${i}` });
      const hw = await site.assign(ada, [c.id], { targets: [{ seat: c.seats[0].id, mode: "avoid", level: 2 }] });
      for (const [i, card] of c.cards.entries()) {
        const student = await site.student(card.code);
        const set = await site.open(student, hw);
        await site.ok(`/api/class/sets/${set.id}/deeds`, student, { deeds: [deed(set, 0)] });
        await site.ok(`/api/teach/assignments/${hw}/seats/${c.seats[i].id}`, ada, {
          excused: false,
          dueAt: null,
          score: 5,
          restart: false,
        });
      }
    }
    const rows = (t: string) => site.raw.prepare(`SELECT * FROM ${t}`).all();
    /** Everything the database holds about this id, except the notes that it was deleted. */
    const traces = (id: string) =>
      [...TABLES.split(" "), "users", "identities", "sessions"].filter((t) => JSON.stringify(rows(t)).includes(id));
    return { site, ada, one, two, rows, traces };
  }

  it("a student removes everything about them and nobody else", async () => {
    const { site, ada, one, two, rows, traces } = await full();
    const [gone, kept] = one.seats.map((s) => s.id);
    expect(traces(gone).length).toBeGreaterThan(5);
    await site.ok(`/api/teach/classes/${one.id}/delete-seats`, ada, { seats: [gone] });
    expect(traces(gone)).toEqual([]);
    expect(traces(kept).length).toBeGreaterThan(4);
    expect(rows("attempts")).toHaveLength(3);
    expect((await two.detail()).sets).toHaveLength(2);
    expect((await site.send("/api/class/sign-in", "", { code: one.cards[0].code })).status).toBe(403);
  });

  it("a class, then everything, leaves only the teacher's account", async () => {
    const { site, ada, one, rows } = await full();
    await site.ok(`/api/teach/classes/${one.id}/delete`, ada, {});
    expect((await site.ok<Workspace>("/api/teach/workspace", ada)).classes.map((c) => c.label)).toEqual(["Two"]);
    expect(rows("users")).toHaveLength(3);
    await site.ok("/api/teach/delete-everything", ada, {});
    for (const t of TABLES.split(" ")) expect(rows(t), t).toEqual([]);
    expect(rows("users")).toHaveLength(1);
    expect(await roleOf(site, ada)).toBe("teacher");
  });

  it("happens by itself 60 days after the year ends", async () => {
    const { site, ada, one, two, rows } = await full();
    const end = START + 150 * DAY;
    await site.ok(`/api/teach/classes/${two.id}`, ada, { label: "Two", gradebook: "done", yearEnd: end + DAY });
    await deleteExpired(site.db, end + 60 * DAY);
    expect(rows("classes")).toHaveLength(2);
    await deleteExpired(site.db, end + 60 * DAY + 1);
    expect(rows("classes")).toMatchObject([{ id: two.id }]);
    expect(rows("enrollments")).toHaveLength(2);
    expect(JSON.stringify(rows("audit_log"))).toContain(one.id);
  });

  it("is done again if an old copy of the database is restored", async () => {
    const { site, ada, one, two, traces } = await full();
    const before = Buffer.from(site.raw.serialize());
    const student = one.seats[0].id;
    await site.ok(`/api/teach/classes/${one.id}/delete-seats`, ada, { seats: [student] });
    await site.ok(`/api/teach/classes/${two.id}/delete`, ada, {});
    // scripts/class-restore.mjs does this and more, at once. This is the daily job, which would catch it anyway.
    const list = site.raw.prepare("SELECT * FROM deletions").all();
    site.raw.deserialize(before);
    site.raw.exec("PRAGMA foreign_keys = ON");
    expect(traces(student)).not.toEqual([]);
    const put = site.raw.prepare("INSERT OR REPLACE INTO deletions (id, tenant_id, kind, at) VALUES (?, ?, ?, ?)");
    for (const d of list) put.run(d.id, d.tenant_id, d.kind, d.at);
    await deleteExpired(site.db, site.clock.now);
    expect(traces(student)).toEqual([]);
    expect(traces(two.id)).toEqual([]);
    expect(traces(one.id)).not.toEqual([]);
  });

  it("never touches a teacher, and forgets its own notes in time", async () => {
    const { site, rows } = await full();
    const [teacher] = site.raw.prepare("SELECT id, tenant_id FROM users WHERE role = 'teacher'").all();
    site.raw.prepare("INSERT INTO deletions VALUES (?, ?, 'student', ?)").run(teacher.id, teacher.tenant_id, START);
    await deleteExpired(site.db, START + DAY);
    expect(rows("users").some((u) => u.id === teacher.id)).toBe(true);
    await deleteExpired(site.db, START + 46 * DAY);
    expect(rows("deletions")).toEqual([]);
  });
});

it("notes who saw, exported or deleted student records, by id", async () => {
  const site = testSite();
  const ada = await site.teacher("ada");
  const { id, seats } = await site.classOf(ada, 1);
  const hw = await site.assign(ada, [id]);
  await site.ok(`/api/teach/assignments/${hw}/seats/${seats[0].id}`, ada);
  await site.ok(`/api/teach/classes/${id}/export`, ada, { assignments: [hw], after: null });
  await site.ok(`/api/teach/assignments/${hw}/delete`, ada, {});
  const actions = site.raw.prepare("SELECT action, about FROM audit_log ORDER BY id").all();
  expect(actions.map((a) => a.action)).toEqual([
    "add-class",
    "add-seats",
    "view-class",
    "assign",
    "view-class",
    "view-work",
    "export",
    "delete-assignment",
  ]);
  for (const { about } of actions) expect(about).toMatch(/^[0-9a-f-]{36}( [0-9a-f-]{36})?$/);
});

it("gives homework to several classes at once, each with its own copy", async () => {
  const site = testSite();
  const ada = await site.teacher("ada");
  const [a, b] = [await site.classOf(ada, 1), await site.classOf(ada, 1)];
  await site.ok("/api/teach/assignments", ada, homework([a.id, b.id]));
  const both: ClassDetail[] = [await a.detail(), await b.detail()];
  expect(both.map((c) => c.assignments.length)).toEqual([1, 1]);
  expect(both[0].assignments[0].id).not.toBe(both[1].assignments[0].id);
});
