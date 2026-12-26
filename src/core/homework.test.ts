import { describe, expect, it } from "vitest";
import type { OverrideValues } from "./classApi";
import { classroomValue, extraFor, gradebookValue, paceFlag, pointsFor, requiredSet, statusOf } from "./homework";
import { applyAnswer, applyHints, firstOpen, startSet, totalsOf } from "./practice";

const DUE = 1000;
const a = { dueAt: DUE, late: "accept" as const, points: 10 };
const none = { excused: false, dueAt: null, score: null, restarts: 0 };
const set = (done: number, correct = done, finishedAt: number | null = done === 4 ? 900 : null) => ({
  count: 4,
  done,
  correct,
  answers: done,
  finishedAt,
});

describe("homework", () => {
  it.each([
    ["nothing yet", undefined, none, 900, "not-started", null, null, null, null],
    ["opened but nothing answered", set(0), none, 900, "not-started", null, null, null, null],
    ["nothing by the due date", undefined, none, 1001, "missing", 0, "Not done", 0, 0],
    ["some, before it's due", set(2), none, 900, "partly", 5, null, 5, 50],
    ["some, after it's due", set(2), none, 1001, "partly", 5, "Not done", 5, 50],
    ["all", set(4), none, 1001, "done", 10, "Done", 10, 100],
    ["all, with one never right", set(4, 3), none, 1001, "done", 7.5, "Done", 7.5, 75],
    ["all, late", set(4, 4, 1002), none, 1003, "late", 10, "Done", 10, 100],
    ["all by an extended date", set(4, 4, 1002), { ...none, dueAt: 1100 }, 1003, "done", 10, "Done", 10, 100],
    ["excused", set(2), { ...none, excused: true }, 1001, "excused", null, "Excused", "Excused", "Excused"],
    ["the teacher's own score", set(2), { ...none, score: 8 }, 1001, "partly", 8, "Not done", 8, 80],
  ])("%s", (_, work, o, now, status, points, done, asPoints, percent) => {
    expect(statusOf(a, o, work, now)).toBe(status);
    expect(pointsFor(a, o, work, now)).toBe(points);
    expect((["done", "points", "percent"] as const).map((f) => gradebookValue(f, a, o, work, now))).toEqual([
      done,
      asPoints,
      percent,
    ]);
  });

  it("gives Google Classroom all the points or none when marked as done, unless the teacher scored it", () => {
    const value = (o: Partial<OverrideValues> = {}) => classroomValue("done", a, { ...none, ...o }, set(4, 3), 1001);
    expect([value(), value({ score: 8 }), value({ excused: true })]).toEqual([10, 8, "Excused"]);
    expect([900, 1001].map((now) => classroomValue("done", a, none, set(2), now))).toEqual([null, 0]);
  });

  it.each([
    ["all fast and all right", 10, 10, 10, "perfect"],
    ["nearly all fast", 8, 10, 10, "perfect"],
    ["some fast, all right", 7, 10, 10, null],
    ["all fast, one missed", 10, 10, 9, null],
    ["all fast and right, but not finished", 6, 6, 6, null],
    ["guessing between two choices", 10, 10, 5, "rushing"],
    ["fast and mostly wrong, partway", 3, 5, 1, "rushing"],
    ["slow and mostly wrong: needs help, isn't rushing", 1, 10, 2, null],
    ["too few to judge", 2, 2, 0, null],
  ])("notices speed: %s", (_, fast, done, firstTry, flag) => {
    expect(paceFlag({ fast, done, firstTry, count: 10, finishedAt: done === 10 ? 1 : null })).toBe(flag);
  });

  it("uses the newest set after starting over", () => {
    const sets = [
      { kind: "required" as const, number: 0 },
      { kind: "extra" as const, number: 1 },
      { kind: "required" as const, number: 1 },
    ];
    expect(requiredSet(sets, 1)).toBe(sets[2]);
    expect(requiredSet(sets, 2)).toBeUndefined();
  });

  it("counts extra credit by first tries, up to the cap", () => {
    const extra = (firstTry: number, finishedAt: number | null = 1) => ({
      kind: "extra" as const,
      firstTry,
      count: 5,
      finishedAt,
    });
    const rules = { points: 1.5, accuracy: 80, cap: 2 };
    expect(extraFor(rules, [extra(4), extra(3), extra(5, null)])).toEqual({
      finished: 2,
      counted: 1,
      points: 1.5,
      underway: true,
    });
    expect(extraFor(rules, [extra(5), extra(5), extra(5)]).points).toBe(3);
    expect(extraFor(null, [extra(5)]).points).toBe(0);
  });
});

describe("answers in any order", () => {
  const right = { correct: true, skills: [] };
  const wrong = { correct: false, skills: [] };

  it("count the same however they arrive", () => {
    let s = startSet(3, null);
    s = applyAnswer(s, 2, "c", right, 0);
    s = applyHints(s, 0, 1);
    s = applyAnswer(s, 0, "x", wrong, 0);
    s = applyAnswer(s, 0, "a", { ...right, longWay: true }, 0);
    expect(firstOpen(s)).toBe(1);
    expect(totalsOf(s)).toEqual({ count: 3, done: 2, correct: 2, firstTry: 1, longWay: 1, answers: 3, hintsUsed: 1 });
    // Over, so neither a hint nor an answer matters now.
    expect(applyHints(s, 2, 5)).toBe(s);
    expect(applyAnswer(s, 2, "z", wrong, 3).attempts).toBe(s.attempts);
    // Except a shorter way.
    s = applyAnswer(s, 0, "b", right, 1);
    expect(totalsOf(s)).toMatchObject({ done: 2, longWay: 0, answers: 4 });
    expect(firstOpen(applyAnswer(s, 1, "b", right, 0))).toBe(3);
  });
});
