import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import type { ClassDetail, StudentHome } from "../src/core/classApi";
import { deleteExpired } from "./db/deleting";
import { migrate } from "./testing/nodeSqlite";
import { DAY, deed, START, testSite } from "./testing/site";

/** Two classes of three as they were before student records, each seat with homework, and nicknames in every state. */
function before() {
  const raw = new DatabaseSync(":memory:");
  migrate(raw, (n) => n < "0005");
  const add = (table: string, ...values: (string | number | null)[]) =>
    raw.prepare(`INSERT INTO ${table} VALUES (${values.map(() => "?").join()})`).run(...values);
  add("tenants", "t", 1);
  for (const c of ["a", "b"]) {
    add("classes", c, "t", `Class ${c}`, "done", START, 3, 1);
    add(
      "assignments",
      `hw-${c}`,
      "t",
      c,
      "flip-quest",
      "T",
      "",
      "{}",
      null,
      1,
      2,
      10,
      0,
      9,
      "accept",
      ...Array(4).fill(null),
      1,
    );
    for (const seat of [1, 2, 3]) {
      const user = `${c}${seat}`;
      add("users", user, "t", "student", seat);
      add("enrollments", user, c, "t", seat, 3 - seat, "card", 10 + seat);
      add("overrides", `hw-${c}`, user, "t", 0, null, 0, 7);
      raw
        .prepare(
          `INSERT INTO practice_sets (id, tenant_id, assignment_id, user_id, kind, number, level, seed, problems, count, hints,
             started_at, done, fast) VALUES (?, 't', ?, ?, 'required', 0, 1, 5, '[1,2]', 2, '[0,0]', 3, 1, 1)`,
        )
        .run(`set-${user}`, `hw-${c}`, user);
      for (const problem of [0, 1])
        add(
          "attempts",
          `set-${user}`,
          problem,
          1,
          `k${problem}`,
          "t",
          '"<"',
          1,
          0,
          null,
          null,
          "[]",
          0,
          5,
          40 + problem,
          60,
        );
    }
    add("nicknames", `${c}1`, "t", "Comet", `pass-${c}`, null, 0);
    add("nicknames", `${c}2`, "t", null, null, "Nova", 1);
  }
  return raw;
}
const all = (raw: DatabaseSync, sql: string) =>
  raw
    .prepare(sql)
    .all()
    .map((row) => ({ ...row }));

describe("moving to student records", () => {
  it("gives every seat one record of its own, and loses nothing", () => {
    const raw = before();
    const kept = "users assignments overrides practice_sets attempts".split(" ");
    const old = kept.map((t) => all(raw, `SELECT * FROM ${t}`));
    const seats =
      "SELECT user_id, class_id, tenant_id, seat, position, source, created_at FROM enrollments ORDER BY user_id";
    const oldSeats = all(raw, seats);
    migrate(raw, (n) => n === "0005");

    expect(kept.map((t) => all(raw, `SELECT * FROM ${t}`))).toEqual(old);
    expect(all(raw, seats)).toEqual(oldSeats);
    const records = all(raw, "SELECT s.*, e.user_id FROM students s JOIN enrollments e ON e.student_id = s.id");
    expect(records).toHaveLength(6);
    expect(all(raw, "SELECT id FROM students")).toHaveLength(6);
    expect(new Set(records.map((r) => r.id)).size).toBe(6);
    for (const { id } of records)
      expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-a[0-9a-f]{3}-[0-9a-f]{12}$/);
    // Nothing that says who it is, not even a seat number.
    expect(all(raw, "SELECT name FROM pragma_table_info('students')").map((c) => c.name)).toEqual([
      "id",
      "tenant_id",
      "created_at",
    ]);
    expect(
      all(
        raw,
        "SELECT e.user_id AS seat, n.approved, n.pass, n.proposed, n.refused FROM nicknames n JOIN enrollments e ON e.student_id = n.student_id ORDER BY 1",
      ),
    ).toEqual(
      ["a", "b"].flatMap((c) => [
        { seat: `${c}1`, approved: "Comet", pass: `pass-${c}`, proposed: null, refused: 0 },
        { seat: `${c}2`, approved: null, pass: null, proposed: "Nova", refused: 1 },
      ]),
    );
    expect(all(raw, "PRAGMA foreign_key_check")).toEqual([]);
  });

  it("works on an empty database", () => {
    const raw = new DatabaseSync(":memory:");
    migrate(raw);
    expect(all(raw, "SELECT * FROM students")).toEqual([]);
  });
});

describe("letting practice sets stand alone", () => {
  it("keeps every set and answer exactly, and knows what each was", () => {
    const raw = before();
    migrate(raw, (n) => n === "0005");
    const [sets, answers] = ["practice_sets", "attempts"].map((t) => all(raw, `SELECT * FROM ${t} ORDER BY 1, 2, 3`));
    expect([sets.length, answers.length]).toEqual([6, 12]);
    migrate(raw, (n) => n === "0006");

    expect(all(raw, "SELECT * FROM attempts ORDER BY 1, 2, 3")).toEqual(answers);
    const now = all(raw, "SELECT * FROM practice_sets ORDER BY id");
    expect(now).toEqual(sets.map((s) => ({ ...s, source: "homework", activity: "flip-quest", worked_at: 41 })));
    expect(all(raw, "PRAGMA foreign_key_check")).toEqual([]);
    // Answers still go with their set, and sets with their student and their homework.
    raw.exec("DELETE FROM users WHERE id = 'a1'; DELETE FROM assignments WHERE id = 'hw-b'");
    expect(all(raw, "SELECT count(*) AS n FROM practice_sets")).toEqual([{ n: 2 }]);
    expect(all(raw, "SELECT count(*) AS n FROM attempts")).toEqual([{ n: 4 }]);
  });
});

/** A student with a seat in each of two teachers' classes. Nothing on the site can do this yet, so the test does. */
async function twoSeats() {
  const site = testSite();
  const [ada, grace] = [await site.teacher("ada"), await site.teacher("grace")];
  const [one, two] = [await site.classOf(ada, 2, "One"), await site.classOf(grace, 2, "Two")];
  const recordOf = (seat: string) =>
    site.raw.prepare("SELECT student_id AS id FROM enrollments WHERE user_id = ?").get(seat)?.id as string;
  const [a, b] = [one.seats[0].id, two.seats[0].id];
  const spare = recordOf(b);
  site.raw.prepare("UPDATE enrollments SET student_id = ? WHERE user_id = ?").run(recordOf(a), b);
  site.raw.prepare("DELETE FROM students WHERE id = ?").run(spare);
  const [inOne, inTwo] = [await site.student(one.cards[0].code), await site.student(two.cards[0].code)];
  await site.ok("/api/class/nickname", inOne, { nickname: "Comet" });
  await site.ok(`/api/teach/classes/${one.id}/nicknames`, ada, {
    answers: [{ seat: a, nickname: "Comet", decision: "approve" }],
  });
  const work = [];
  for (const [who, cls, student] of [
    [ada, one, inOne],
    [grace, two, inTwo],
  ] as const) {
    const hw = await site.assign(who, [cls.id]);
    const set = await site.open(student, hw);
    await site.ok(`/api/class/sets/${set.id}/deeds`, student, { deeds: [deed(set, 0)] });
    work.push({ hw, set: set.id });
  }
  const records = () =>
    site.raw
      .prepare("SELECT id FROM students")
      .all()
      .map((r) => r.id);
  return { site, ada, grace, one, two, a, b, inOne, inTwo, work, recordOf, records };
}

describe("a record with seats in two classes", () => {
  it("keeps its nickname when one class is deleted, and goes with the last", async () => {
    const { site, ada, grace, one, two, a, b, inTwo, recordOf, records } = await twoSeats();
    const shared = recordOf(b);
    expect(recordOf(a)).toBe(shared);
    await site.ok(`/api/teach/classes/${one.id}/delete`, ada, {});
    const home = await site.ok<StudentHome>("/api/class/home", inTwo);
    expect(home.nickname.approved?.name).toBe("Comet");
    expect(home.assignments).toHaveLength(1);
    expect(records()).toContain(shared);
    expect(records()).toHaveLength(2);
    await site.ok(`/api/teach/classes/${two.id}/delete-seats`, grace, { seats: [b] });
    expect(records()).not.toContain(shared);
    expect(site.raw.prepare("SELECT * FROM nicknames").all()).toEqual([]);
  });

  it("shows neither teacher, nor either card, the other class's work", async () => {
    const { site, ada, grace, one, two, a, b, inOne, inTwo, work } = await twoSeats();
    for (const [who, cls, other, seat, theirs] of [
      [ada, one, two, a, work[1]],
      [grace, two, one, b, work[0]],
    ] as const) {
      const detail = await site.ok<ClassDetail>(`/api/teach/classes/${cls.id}`, who);
      expect(JSON.stringify(detail)).not.toMatch(new RegExp(`${theirs.hw}|${theirs.set}`));
      expect((await site.send(`/api/teach/classes/${other.id}`, who)).status).toBe(404);
      expect((await site.send(`/api/teach/assignments/${theirs.hw}/seats/${seat}`, who)).status).toBe(404);
    }
    for (const [student, own, theirs] of [
      [inOne, work[0], work[1]],
      [inTwo, work[1], work[0]],
    ] as const) {
      const home = await site.ok<StudentHome>("/api/class/home", student);
      expect(home.assignments.map((x) => x.id)).toEqual([own.hw]);
      expect((await site.send(`/api/class/assignments/${theirs.hw}/set`, student, { kind: "required" })).status).toBe(
        404,
      );
      expect((await site.send(`/api/class/sets/${theirs.set}/deeds`, student, { deeds: [] })).status).toBe(400);
    }
  });
});

describe("no record is left behind", () => {
  it("by deleting a student, a class, a finished year or everything", async () => {
    const site = testSite();
    const ada = await site.teacher("ada");
    const [one, two, three] = [await site.classOf(ada, 3), await site.classOf(ada, 2), await site.classOf(ada, 2)];
    /** Records there are, records that have a seat, and seats. */
    const count = () => {
      const n = (sql: string) => site.raw.prepare(`SELECT count(*) AS n FROM ${sql}`).get()!.n;
      return [n("students"), n("students WHERE id IN (SELECT student_id FROM enrollments)"), n("enrollments")];
    };
    expect(count()).toEqual([7, 7, 7]);
    await site.ok(`/api/teach/classes/${one.id}/delete-seats`, ada, { seats: [one.seats[1].id] });
    expect(count()).toEqual([6, 6, 6]);
    await site.ok(`/api/teach/classes/${two.id}/delete`, ada, {});
    expect(count()).toEqual([4, 4, 4]);
    await site.ok(`/api/teach/classes/${three.id}`, ada, {
      label: "Old",
      gradebook: "done",
      yearEnd: START - 61 * DAY,
    });
    await deleteExpired(site.db, START);
    expect(count()).toEqual([2, 2, 2]);
    await site.ok("/api/teach/delete-everything", ada, {});
    expect(count()).toEqual([0, 0, 0]);
  });
});
