import { describe, expect, it } from "vitest";
import type { StudentAssignment, StudentProgress } from "./classApi";
import { dayWords, dueIn, homeworkToDo, marksFor, nextSteps, type Practicable } from "./nextSteps";

const at = (day: number, hour = 12) => new Date(2027, 0, day, hour).getTime();
const NOW = at(13); // a Wednesday
const DAY = 86_400_000;

const ALL: Practicable[] = [
  { id: "a1", title: "A one", subject: "A" },
  { id: "a2", title: "A two", subject: "A" },
  { id: "b1", title: "B one", subject: "B" },
  { id: "b2", title: "B two", subject: "B" },
  { id: "c1", title: "C one", subject: "C" },
];
const homework = (activity: string, dueAt: number, more: Partial<StudentAssignment> = {}): StudentAssignment => ({
  ...{ id: `hw-${activity}`, activity, title: `Homework ${activity}`, opensAt: 0, dueAt, status: "not-started" },
  ...{ closed: false, done: 0, count: 6, extra: null, points: 10, finishedAt: null, result: null },
  ...more,
});
const begun = (activity: string, done = 3, more = {}) => ({ activity, mode: null, level: 2, done, count: 6, ...more });
const known = (assignments: StudentAssignment[] = [], progress: Partial<StudentProgress> = {}) => ({
  assignments,
  progress: { underway: [], finished: [], last: null, ...progress },
});
const steps = (home: ReturnType<typeof known>, subject?: string) => nextSteps(home, NOW, ALL, subject);
const chosen = (home: ReturnType<typeof known>, subject?: string) =>
  steps(home, subject).map((s) => `${s.rule} ${s.activity}`);

describe("each rule", () => {
  it("1: homework, soonest due first, opening the homework itself", () => {
    const home = known([homework("b1", at(20)), homework("a2", at(15), { done: 4, status: "partly" })]);
    expect(steps(home).slice(0, 2)).toEqual([
      {
        ...{ rule: "homework", activity: "a2", title: "Homework a2", reason: "Due Friday. You've done 4 of 6." },
        ...{ to: "/class/a/hw-a2", button: "Carry on" },
      },
      {
        ...{ rule: "homework", activity: "b1", title: "Homework b1", reason: "Due Jan 20. 6 problems." },
        ...{ to: "/class/a/hw-b1", button: "Start" },
      },
    ]);
  });

  it("1: homework that's late but still open stays first, with its date and nothing about being behind", () => {
    const [first] = steps(known([homework("a1", at(15)), homework("b1", at(8), { status: "missing" })]));
    expect(first).toMatchObject({ activity: "b1", reason: "Due Jan 8. 6 problems." });
  });

  it("1: homework that's finished, excused or closed isn't suggested", () => {
    for (const over of [{ status: "done" }, { status: "late" }, { status: "excused" }, { closed: true }] as const)
      expect(chosen(known([homework("a1", at(15), over)]))[0]).toBe("new a1");
  });

  it("2: practice that was begun, the last one worked on first, opening at its level and way", () => {
    const home = known([], { underway: [begun("b1", 3, { mode: "spot" }), begun("a1", 0)], last: "b1" });
    expect(steps(home).slice(0, 2)).toMatchObject([
      { rule: "underway", activity: "b1", title: "B one", reason: "You've done 3 of 6, and they're saved." },
      { rule: "underway", activity: "a1", reason: "You've started this one, and it's saved." },
    ]);
    expect(steps(home)[0].to).toBe("/practice/b1?mode=spot&level=2&start=1");
  });

  it("6: the next activity in teaching order, starting with the subject last worked in", () => {
    expect(chosen(known())).toEqual(["new a1", "new a2", "new b1"]);
    expect(chosen(known([], { finished: ["b1"], last: "b1" }))).toEqual(["new b2", "new a1", "new a2"]);
    expect(steps(known())[0]).toMatchObject({ reason: "New for you.", to: "/practice/a1?start=1", button: "Start" });
  });

  it("6: goes on to other subjects when that one is finished", () => {
    expect(chosen(known([], { finished: ["b1", "b2"], last: "b2" }))[0]).toBe("new a1");
  });
});

describe("ties", () => {
  it("between rules: homework, then practice begun, then something new", () => {
    const home = known([homework("c1", at(15))], { underway: [begun("b2")], last: "b2" });
    expect(chosen(home)).toEqual(["homework c1", "underway b2", "new b1"]);
  });
  it("homework due at the same moment: the one begun, then the order given", () => {
    const due = at(15);
    const home = known([homework("a1", due), homework("b1", due), homework("c1", due, { done: 1, status: "partly" })]);
    expect(chosen(home)).toEqual(["homework c1", "homework a1", "homework b1"]);
  });
  it("two sets begun for one activity: only the last one worked on", () => {
    const home = known([], { underway: [begun("a1", 2, { level: 3 }), begun("a1", 5)] });
    expect(steps(home).filter((s) => s.activity === "a1")).toMatchObject([
      { reason: expect.stringContaining("2 of 6") },
    ]);
  });
  it("homework and practice begun for the same activity: both, homework first, and it's never called new", () => {
    const home = known([homework("a1", at(15))], { underway: [begun("a1")] });
    expect(chosen(home)).toEqual(["homework a1", "underway a1", "new a2"]);
  });
  it("finished before and begun again: still something to carry on with", () => {
    expect(chosen(known([], { finished: ["a1"], underway: [begun("a1")] }))[0]).toBe("underway a1");
  });
});

describe("inside a subject", () => {
  it("chooses only from that subject", () => {
    const home = known([homework("a1", at(14)), homework("b2", at(20))], { underway: [begun("c1")], last: "c1" });
    expect(chosen(home, "B")).toEqual(["homework b2", "new b1"]);
  });
  it("has nothing to suggest when it has no practice sets, or all are finished", () => {
    expect(chosen(known(), "Calculus")).toEqual([]);
    expect(chosen(known([], { finished: ["a1", "a2"] }), "A")).toEqual([]);
  });
});

it("never gives more than three, or mentions being behind, other students or time", () => {
  const home = known(
    ALL.map((a, i) => homework(a.id, at(8 + i))),
    { underway: ALL.map((a) => begun(a.id)) },
  );
  expect(steps(home)).toHaveLength(3);
  for (const s of steps(home)) expect(s.reason).not.toMatch(/late|behind|overdue|missing|class|minute/i);
});

it("suggests homework about an activity that no longer has practice sets, outside a subject", () => {
  expect(chosen(known([homework("gone", at(15))]))[0]).toBe("homework gone");
});

it("says days in words for the next six days, and as a date otherwise", () => {
  const said = [12, 13, 14, 15, 19, 20].map((d) => dayWords(at(d, 23), NOW));
  expect(said).toEqual(["Jan 12", "today", "tomorrow", "Friday", "Tuesday", "Jan 20"]);
  expect(dayWords(new Date(2027, 2, 14, 23, 59).getTime(), new Date(2027, 2, 13, 0, 1).getTime())).toBe("tomorrow");
});

describe("marks", () => {
  it("gives an activity one mark, homework first, then what's begun, then done", () => {
    const finished = ["a1", "a2", "b1"];
    const home = known([homework("a1", at(20)), { ...homework("a1", at(15)), id: "sooner" }], {
      ...{ finished, underway: [begun("a1"), begun("a2", 4), begun("a2", 1), begun("b2", 0)] },
    });
    expect(Object.fromEntries(marksFor(home, NOW))).toEqual({
      a1: { kind: "due", words: "Due Friday" },
      a2: { kind: "underway", words: "4 of 6 done" },
      b1: { kind: "done", words: "Done" },
      b2: { kind: "underway", words: "Started" },
    });
  });
  it("has none for an activity nobody has touched", () => expect(marksFor(known(), NOW).size).toBe(0));
});

it("counts what's due in a subject", () => {
  const home = known([
    homework("a1", at(15)),
    homework("a2", at(15, 23)),
    homework("b1", at(14)),
    homework("b2", at(18)),
  ]);
  const due = (subject: string) => dueIn(home, NOW, (id) => ALL.find((a) => a.id === id)?.subject === subject);
  expect(["A", "B", "C"].map(due)).toEqual(["2 due Friday", "2 due, starting tomorrow", null]);
});

it("puts homework in order without changing the list it was given", () => {
  const list = [homework("a1", NOW + 2 * DAY), homework("b1", NOW + DAY)];
  expect(homeworkToDo(list).map((a) => a.activity)).toEqual(["b1", "a1"]);
  expect(list[0].activity).toBe("a1");
});
