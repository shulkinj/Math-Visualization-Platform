import { describe, expect, it } from "vitest";
import type { ClassDetail, DeedsSaved, SetWork, StudentHome, StudentSet, Workspace } from "../src/core/classApi";
import { PRACTICE } from "./practiceList";
import { DAY, deed, homework, START, testSite } from "./testing/site";

async function classroom(changes = {}, count = 2) {
  const site = testSite();
  const ada = await site.teacher("ada");
  const room = await site.classOf(ada, count);
  const hw = await site.assign(ada, [room.id], changes);
  const students = await Promise.all(room.cards.map((c) => site.student(c.code)));
  const send = (cookie: string, set: StudentSet, ...deeds: unknown[]) =>
    site.ok<DeedsSaved>(`/api/class/sets/${set.id}/deeds`, cookie, { deeds });
  const home = async (cookie: string) => (await site.ok<StudentHome>("/api/class/home", cookie)).assignments;
  const change = (seat: number, values = {}) =>
    site.ok(`/api/teach/assignments/${hw}/seats/${room.seats[seat].id}`, ada, {
      excused: false,
      dueAt: null,
      score: null,
      restart: false,
      ...values,
    });
  const finish = async (cookie: string, kind = "required", right = true) => {
    const set = await site.open(cookie, hw, kind);
    for (let i = 0; i < set.problems.length; i++)
      await send(cookie, set, ...(right ? [] : [deed(set, i, false)]), deed(set, i));
    return set;
  };
  return { site, ada, room, hw, students, send, home, change, finish };
}

describe("a set", () => {
  it("is different for each student, the same on every device, and saved with its problems", async () => {
    const { site, hw, students } = await classroom({ count: 6 });
    const [a, b] = [await site.open(students[0], hw), await site.open(students[1], hw)];
    expect(a.problems).toHaveLength(6);
    expect(a.problems).not.toEqual(b.problems);
    expect(await site.open(students[0], hw)).toEqual(a);
  });

  it("is made once when two devices open it together", async () => {
    const { site, hw, students } = await classroom();
    const both = await Promise.all([1, 2, 3].map(() => site.open(students[0], hw)));
    expect(new Set(both.map((s) => s.id)).size).toBe(1);
    expect(site.raw.prepare("SELECT count(*) AS n FROM practice_sets").get()).toEqual({ n: 1 });
  });

  it("can be the same for everyone, until someone starts over", async () => {
    const { site, hw, students, change, finish } = await classroom({ sameForAll: true, count: 6 });
    const [a, b] = [await finish(students[0]), await site.open(students[1], hw)];
    expect(a.problems).toEqual(b.problems);
    await change(0, { restart: true });
    expect((await site.open(students[0], hw)).problems).not.toEqual(b.problems);
  });

  it("can be at another mode or level for one student, who isn't told", async () => {
    const site = testSite();
    const ada = await site.teacher("ada");
    const room = await site.classOf(ada, 2);
    const hw = await site.assign(ada, [room.id], {
      activity: "solving-equations",
      mode: "explore",
      targets: [{ seat: room.seats[1].id, mode: "avoid", level: 2 }],
    });
    const students = await Promise.all(room.cards.map((c) => site.student(c.code)));
    const [usual, different] = await Promise.all(students.map((s) => site.open(s, hw)));
    const saved = site.raw.prepare("SELECT id, mode, level FROM practice_sets").all();
    expect(saved).toContainEqual({ id: usual.id, mode: "explore", level: 1 });
    expect(saved).toContainEqual({ id: different.id, mode: "avoid", level: 2 });
    const homes = await Promise.all(students.map((s) => site.ok<StudentHome>("/api/class/home", s)));
    expect(homes[0].assignments).toEqual(homes[1].assignments);
    expect(Object.keys(different).sort()).toEqual(Object.keys(usual).sort());
    expect(JSON.stringify([homes[1].assignments, { ...different, problems: null }])).not.toMatch(/"(mode|level)"/);
  });

  it("works for every activity, mode and level that can be assigned", async () => {
    for (const [activity, { levels, modes }] of Object.entries(PRACTICE))
      for (const mode of modes?.map((m) => m.id) ?? [null])
        for (const { id: level } of levels) {
          const { site, students, finish, home } = await classroom({ activity, mode, level, count: 2 }, 1);
          await finish(students[0]);
          expect((await home(students[0]))[0], `${activity} ${mode} ${level}`).toMatchObject({
            status: "done",
            done: 2,
          });
          expect(site.raw.prepare("SELECT correct, first_try FROM practice_sets").get()).toEqual({
            correct: 2,
            first_try: 2,
          });
        }
  }, 30_000);

  it("isn't offered before it opens", async () => {
    const { site, hw, students, home } = await classroom({ opensAt: START + DAY });
    expect(await home(students[0])).toEqual([]);
    expect((await site.send(`/api/class/assignments/${hw}/set`, students[0], { kind: "required" })).status).toBe(404);
    site.raw.prepare("UPDATE sessions SET last_seen_at = ?, created_at = ?").run(START + DAY, START + DAY);
    site.clock.now += DAY;
    expect(await home(students[0])).toHaveLength(1);
  });
});

describe("answers", () => {
  it("are checked by the server, whatever the page claims", async () => {
    const { site, students, send, hw } = await classroom();
    const set = await site.open(students[0], hw);
    const { results } = await send(students[0], set, deed(set, 0, false), deed(set, 0));
    expect(results.map((r) => r.checked?.correct)).toEqual([false, true]);
    const claim = await site.send(`/api/class/sets/${set.id}/deeds`, students[0], {
      deeds: [{ ...deed(set, 1, false), correct: true }],
    });
    expect(claim.status).toBe(400);
  });

  it("count once when sent again, together or apart", async () => {
    const { site, students, send, hw } = await classroom();
    const set = await site.open(students[0], hw);
    const wrong = deed(set, 0, false);
    const first = await send(students[0], set, wrong);
    expect(await send(students[0], set, wrong)).toEqual(first);
    await Promise.all([1, 2, 3, 4].map(() => send(students[0], set, wrong, deed(set, 1))));
    expect(await site.open(students[0], hw)).toMatchObject({ attempts: [{ index: 0 }, { index: 1 }] });
    expect(site.raw.prepare("SELECT answers, done, correct FROM practice_sets").get()).toEqual({
      answers: 2,
      done: 1,
      correct: 1,
    });
  });

  it("from two devices at once are all kept, with the right totals", async () => {
    const { site, students, send, hw } = await classroom({ count: 4 });
    const set = await site.open(students[0], hw);
    await Promise.all([0, 1, 2, 3].map((i) => send(students[0], set, deed(set, i))));
    expect(site.raw.prepare("SELECT answers, done, first_try, version FROM practice_sets").get()).toEqual({
      answers: 4,
      done: 4,
      first_try: 4,
      version: 4,
    });
  });

  it("after a problem is over change nothing", async () => {
    const { site, students, send, hw } = await classroom({ activity: "flip-quest", mode: null });
    const set = await site.open(students[0], hw);
    expect(set.tries).toBe(1);
    const { results } = await send(students[0], set, deed(set, 0, false), deed(set, 0));
    expect(results.map((r) => r.checked?.correct)).toEqual([false, undefined]);
    expect(site.raw.prepare("SELECT done, correct FROM practice_sets").get()).toEqual({ done: 1, correct: 0 });
  });

  it("that are nonsense are dropped, without losing the rest", async () => {
    const { site, students, send, hw } = await classroom();
    const set = await site.open(students[0], hw);
    const { results } = await send(
      students[0],
      set,
      deed(set, 0, true, { response: { moves: [{ x: 1 }] } }),
      deed(set, 0, true, { problem: 9 }),
      deed(set, 0),
    );
    expect(results.map((r) => r.checked?.correct)).toEqual([undefined, undefined, true]);
  });

  it("keep the hints taken first, even if the page forgets them", async () => {
    const { site, students, send, hw } = await classroom();
    const set = await site.open(students[0], hw);
    await send(students[0], set, deed(set, 0, true, { response: null, hints: 2 }));
    expect((await site.open(students[0], hw)).hints).toEqual([2, 0, 0]);
    await send(students[0], set, deed(set, 0, true, { hints: 0 }));
    expect(site.raw.prepare("SELECT hints FROM attempts").get()).toEqual({ hints: 2 });
    expect(site.raw.prepare("SELECT correct, first_try, hints_used FROM practice_sets").get()).toEqual({
      correct: 1,
      first_try: 0,
      hints_used: 2,
    });
  });

  it("show the teacher every try, with its mistake and time", async () => {
    const { site, ada, room, students, send, hw } = await classroom();
    const set = await site.open(students[0], hw);
    await send(students[0], set, deed(set, 0, false, { seconds: 45 }), deed(set, 0));
    const [work] = await site.ok<SetWork[]>(`/api/teach/assignments/${hw}/seats/${room.seats[0].id}`, ada);
    expect(work.attempts).toMatchObject([
      { index: 0, tryNumber: 1, seconds: 45, checked: { correct: false, mistake: expect.any(String) } },
      { index: 0, tryNumber: 2, checked: { correct: true } },
    ]);
    expect(work.problems).toEqual(set.problems);
  });
});

describe("speed", () => {
  const paced = async (seconds: number, right: boolean) => {
    const c = await classroom({ activity: "flip-quest", mode: null, count: 4 });
    const set = await c.site.open(c.students[0], c.hw);
    for (let i = 0; i < 4; i++) await c.send(c.students[0], set, deed(set, i, right, { seconds }));
    const detail = await c.site.ok<ClassDetail>(`/api/teach/classes/${c.room.id}`, c.ada);
    return { ...c, saved: detail.sets[0] };
  };

  it("is counted for the teacher, for right and wrong answers", async () => {
    expect((await paced(1, true)).saved).toMatchObject({ fast: 4, usualSeconds: 1, firstTry: 4 });
    expect((await paced(1, false)).saved).toMatchObject({ fast: 4, usualSeconds: 1, firstTry: 0 });
    expect((await paced(20, true)).saved).toMatchObject({ fast: 0, usualSeconds: 20 });
  });

  it("is judged by first answers, because a second try is often quick", async () => {
    const c = await classroom({ count: 1 });
    const set = await c.site.open(c.students[0], c.hw);
    await c.send(c.students[0], set, deed(set, 0, false, { seconds: 40 }), deed(set, 0, true, { seconds: 1 }));
    expect(c.site.raw.prepare("SELECT fast, usual_seconds FROM practice_sets").get()).toEqual({
      fast: 0,
      usual_seconds: 40,
    });
  });

  it("is never told to the student, and changes nothing they see", async () => {
    const [fast, slow] = [await paced(1, true), await paced(20, true)];
    const [a, b] = [await fast.home(fast.students[0]), await slow.home(slow.students[0])];
    expect(a.map((x) => ({ ...x, id: "" }))).toEqual(b.map((x) => ({ ...x, id: "" })));
    const set = await fast.site.open(fast.students[0], fast.hw);
    expect(JSON.stringify([a, set])).not.toMatch(/"(fast|usualSeconds|seconds)"/);
  });
});

describe("dates", () => {
  it("make work late by when it was done, not when it arrived", async () => {
    const { site, students, send, home, hw } = await classroom({ count: 1 });
    const [a, b] = [await site.open(students[0], hw), await site.open(students[1], hw)];
    // Keep both signed in while the due date passes.
    const due = START + 2 * DAY;
    site.raw.prepare("UPDATE sessions SET last_seen_at = ?, created_at = ?").run(due, due);
    site.clock.now = due + 10 * 60_000;
    await send(students[0], a, deed(a, 0, true, { ago: 20 * 60_000 }));
    await send(students[1], b, deed(b, 0, true));
    expect([(await home(students[0]))[0].status, (await home(students[1]))[0].status]).toEqual(["done", "late"]);
  });

  it("can close homework, but take what was done before", async () => {
    const { site, students, send, home, change, hw } = await classroom({ count: 2, late: "close" });
    const set = await site.open(students[0], hw);
    const due = START + 2 * DAY;
    site.raw.prepare("UPDATE sessions SET last_seen_at = ?, created_at = ?").run(due, due);
    site.clock.now = due + 60_000;
    const { results } = await send(students[0], set, deed(set, 0, true, { ago: 120_000 }), deed(set, 1));
    expect(results).toMatchObject([{ checked: { correct: true } }, { checked: null, closed: true }]);
    expect((await home(students[0]))[0]).toMatchObject({ status: "partly", closed: true, done: 1 });
    expect((await home(students[1]))[0]).toMatchObject({ status: "missing", closed: true });
    expect((await site.send(`/api/class/assignments/${hw}/set`, students[1], { kind: "required" })).status).toBe(409);

    // An extended date opens it again, and isn't late.
    await change(1, { dueAt: due + DAY });
    const late = await site.open(students[1], hw);
    await send(students[1], late, deed(late, 0), deed(late, 1));
    expect((await home(students[1]))[0]).toMatchObject({ status: "done", closed: false, dueAt: due + DAY });
  });
});

describe("extra credit", () => {
  const extra = { points: 2, accuracy: 80, cap: 2 };

  it("comes after the homework, with new problems each time, and counts up to its cap", async () => {
    const { site, students, home, finish, hw } = await classroom({ extra });
    const [me] = students;
    const ask = () => site.send(`/api/class/assignments/${hw}/set`, me, { kind: "extra" });
    expect((await ask()).status).toBe(403);
    const first = await finish(me);
    expect((await home(me))[0].extra).toEqual({ ...extra, finished: 0, counted: 0, underway: false });

    const sets = [first];
    // The second isn't accurate enough on first tries.
    for (const right of [true, false, true, true]) sets.push(await finish(me, "extra", right));
    expect(new Set(sets.map((s) => JSON.stringify(s.problems))).size).toBe(5);
    expect((await home(me))[0].extra).toMatchObject({ finished: 4, counted: 2 });
    expect((await home(me))[0]).toMatchObject({ status: "done", done: 3 });
  });

  it("carries on with one already begun, and is only there if the teacher turned it on", async () => {
    const { site, students, finish, hw } = await classroom({ extra });
    await finish(students[0]);
    expect((await site.open(students[0], hw, "extra")).id).toBe((await site.open(students[0], hw, "extra")).id);
    const off = await classroom();
    await off.finish(off.students[0]);
    expect(
      (await off.site.send(`/api/class/assignments/${off.hw}/set`, off.students[0], { kind: "extra" })).status,
    ).toBe(403);
  });
});

describe("what the teacher changes", () => {
  it("starts a student over with new problems, and keeps the old work", async () => {
    const { site, ada, room, students, home, change, finish, hw } = await classroom();
    const old = await finish(students[0]);
    await Promise.all([change(0, { restart: true }), change(0, { restart: true })]);
    expect((await home(students[0]))[0]).toMatchObject({ status: "not-started", done: 0 });
    const fresh = await site.open(students[0], hw);
    expect(fresh.id).not.toBe(old.id);
    const work = await site.ok<SetWork[]>(`/api/teach/assignments/${hw}/seats/${room.seats[0].id}`, ada);
    expect(work.map((s) => s.attempts.length)).toEqual([3, 0]);
  });

  it("can't change how students work once one has started, but can change the rest", async () => {
    const { site, ada, room, students, hw } = await classroom();
    const { classes: _c, activity: _a, settings: _s, sameForAll: _f, ...edit } = homework([]);
    const save = async (changes: object) =>
      (await site.send(`/api/teach/assignments/${hw}`, ada, { ...edit, ...changes })).status;
    expect(await save({ level: 2 })).toBe(200);
    await site.open(students[0], hw);
    for (const change of [{ level: 1 }, { level: 2, count: 4 }]) expect(await save(change)).toBe(409);
    expect(await save({ level: 2, title: "New title", dueAt: START + 9 * DAY, points: 5 })).toBe(200);
    // One student's own level: fine for someone who hasn't started.
    const own = (seat: number) => ({ level: 2, targets: [{ seat: room.seats[seat].id, mode: "avoid", level: 3 }] });
    expect([await save(own(0)), await save(own(1))]).toEqual([409, 200]);
    expect((await room.detail()).targets).toMatchObject([{ seat: room.seats[1].id, level: 3 }]);
  });

  it("has to be something the activity offers", async () => {
    const { site, ada, room } = await classroom();
    for (const wrong of [
      { activity: "nope" },
      { activity: "constructor" },
      { level: 77 },
      { activity: "flip-quest", mode: "avoid" },
      { activity: "solving-equations", mode: null },
      { activity: "solving-equations", mode: "nope" },
      { targets: [{ seat: room.seats[0].id, mode: "avoid", level: 77 }] },
      { count: 31 },
      { count: 0 },
      { title: " " },
    ])
      expect((await site.send("/api/teach/assignments", ada, homework([room.id], wrong))).status).toBe(400);
  });
});

it("exports every answer, a page at a time", async () => {
  const { site, ada, room, hw } = await classroom({ count: 1 }, 45);
  for (const c of room.cards.slice(2)) await site.open(await site.student(c.code), hw);
  const seen: SetWork[] = [];
  let after: string | null = null;
  do {
    const page: { sets: SetWork[]; next: string | null } = await site.ok(`/api/teach/classes/${room.id}/export`, ada, {
      assignments: [hw],
      after,
    });
    seen.push(...page.sets);
    after = page.next;
  } while (after);
  expect(new Set(seen.map((s) => s.id)).size).toBe(43);
});

describe("what a student's Done list says", () => {
  it("is what the teacher's gradebook has, in the same form", async () => {
    const { site, ada, room, students, finish, home, change } = await classroom({ count: 2, points: 10 });
    const at = site.clock.now;
    expect((await home(students[0]))[0]).toMatchObject({ result: null, finishedAt: null, points: 10 });
    await finish(students[0]);
    expect((await home(students[0]))[0]).toMatchObject({ result: "Done", finishedAt: at });
    for (const [gradebook, result] of [
      ["points", 10],
      ["percent", 100],
    ] as const) {
      const { label, yearEnd } = await room.detail();
      await site.ok(`/api/teach/classes/${room.id}`, ada, { label, yearEnd, gradebook });
      expect((await home(students[0]))[0].result).toBe(result);
      expect((await site.ok<StudentHome>("/api/class/home", students[0])).gradebook).toBe(gradebook);
    }
    await change(0, { score: 7 });
    expect((await home(students[0]))[0].result).toBe(70);
  });
});

describe("a class's card", () => {
  const card = async (site: Awaited<ReturnType<typeof classroom>>["site"], who: string) =>
    (await site.ok<Workspace>("/api/teach/workspace", who)).classes[0];

  it("says what's due next, and how many have finished it", async () => {
    const { site, ada, room, students, finish, change } = await classroom({}, 3);
    await site.assign(ada, [room.id], { title: "Later", dueAt: START + 9 * DAY });
    await site.assign(ada, [room.id], { title: "Not open", opensAt: START + DAY, dueAt: START + DAY + 1 });
    const next = { title: "Homework 1", dueAt: START + 2 * DAY };
    expect((await card(site, ada)).next).toEqual({ ...next, finished: 0, students: 3 });
    await finish(students[0]);
    await finish(students[1]);
    await change(2, { excused: true });
    expect((await card(site, ada)).next).toEqual({ ...next, finished: 2, students: 2 });
    // The set that counts is the new one.
    await change(0, { restart: true });
    expect((await card(site, ada)).next).toMatchObject({ finished: 1 });
  });

  it("counts homework done surprisingly fast, until two weeks after it was due", async () => {
    const { site, ada, hw, students, send } = await classroom({ count: 3 });
    const set = await site.open(students[0], hw);
    for (let i = 0; i < 3; i++) await send(students[0], set, deed(set, i, true, { seconds: 0 }));
    expect((await card(site, ada)).fast).toBe(1);
    // Another teacher sees nothing of it.
    const bob = await site.teacher("bob");
    await site.classOf(bob, 1);
    expect(await card(site, bob)).toMatchObject({ fast: 0, next: null });
    site.clock.now = START + 17 * DAY;
    expect(await card(site, await site.teacher("ada"))).toMatchObject({ fast: 0, next: null });
  });
});
