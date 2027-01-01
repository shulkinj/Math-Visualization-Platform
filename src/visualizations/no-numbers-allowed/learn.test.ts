import { describe, expect, it } from "vitest";
import {
  alwaysHolds,
  draw,
  fits,
  gap,
  givenCount,
  slipIn,
  type Goal,
  type Start,
  type Step,
} from "../../core/constructions";
import { walkProblem } from "../../core/puzzles";
import { EYE_WALK, HALF_WALK, WHY_WALK, WIDTH_WALK } from "./strings";
import {
  ANGLE,
  AROUND,
  carryOff,
  equalSides,
  HALF,
  halvesAngle,
  markAt,
  meeting,
  middle,
  placeOf,
  REACH,
  ROUND,
  segmentStart,
  TRIANGLE,
  walkSteps,
} from "./tasks";

const circle = (center: number, a: number, b: number): Step => ({ make: "circle", center, width: [a, b] });
const line = (a: number, b: number): Step => ({ make: "line", through: [a, b] });
const cross = (a: number, b: number, which: 0 | 1 | { not: number }): Step => ({ make: "cross", of: [a, b], which });
const right = (start: Start, steps: Step[], answer: number, goal: Goal) => {
  expect(fits(start, steps, [answer])).toBe(true);
  const found = [1, 2, 3, 11, 13].map((seed) => alwaysHolds(start, steps, [answer], goal, seed));
  expect(new Set(found).size).toBe(1);
  return found[0];
};

/** What the Learn page tells students, checked. */
describe("the Learn page", () => {
  it("asks questions with one right answer each", () => {
    for (const step of [...EYE_WALK, ...WHY_WALK, ...WIDTH_WALK, ...HALF_WALK]) expect(walkProblem(step)).toBeNull();
  });
  it("starts from a finished triangle", () => {
    expect(right(TRIANGLE.start, [...TRIANGLE.steps], TRIANGLE.corner, equalSides)).toBe(true);
  });

  it("knows the middle, by its own circles or by wider ones", () => {
    expect(right(HALF, [cross(3, 4, 0), cross(3, 4, 1), line(5, 6), cross(2, 7, 0)], 8, middle)).toBe(true);
    // Circles as wide as from A to a point placed by eye, past the middle.
    const wide = [{ make: "free", at: [1.2, 1.6] } as const, circle(0, 0, 5), circle(1, 0, 5)];
    expect(right(HALF, [...wide, cross(6, 7, 0), cross(6, 7, 1), line(8, 9), cross(2, 10, 0)], 11, middle)).toBe(true);
    expect(right(HALF, [{ make: "on", of: 2, at: [0.025, -0.05] }], 5, middle)).toBe(false);
    expect(right(HALF, [cross(3, 4, 0)], 5, middle)).toBe(false);
  });

  const first = givenCount(ANGLE);
  it("knows half an angle, by either crossing or another width", () => {
    // The circle around A meets one side at B, and the other at number 6.
    const sides = [circle(0, 0, 1), cross(4, first, 1)];
    const halves = [...sides, circle(1, 0, 1), circle(6, 0, 1), cross(7, 8, 0), cross(7, 8, 1), line(9, 10)];
    const made = draw(ANGLE, halves);
    const far = [9, 10].find((id) => gap(placeOf(made, id)!, placeOf(made, 0)!) > 0.1)!;
    expect(right(ANGLE, halves, far, halvesAngle)).toBe(true);
    expect(right(ANGLE, halves, far === 9 ? 10 : 9, halvesAngle)).toBe(false);
    // As wide as from B to the other side.
    const other = [...sides, circle(1, 1, 6), circle(6, 1, 6), cross(7, 8, 0)];
    expect(right(ANGLE, other, 9, halvesAngle)).toBe(true);
  });
  it("turns down halfway between two places that don't match", () => {
    const joined = [circle(1, 1, 2), circle(2, 1, 2), cross(5, 6, 0)];
    expect(right(ANGLE, joined, 7, halvesAngle)).toBe(false);
    expect(slipIn(ANGLE, [{ make: "free", at: [0, -0.6] }], [5], halvesAngle, 1)).toBe("by-eye");
  });

  it("gets back to the start in exactly six steps, however the circle is turned", () => {
    for (const edge of [
      [3.3, 0],
      [-1, 2.7],
      [0.4, -2],
    ] as const) {
      const start: Start = { ...ROUND, points: [[0.2, 0.1], edge] };
      const steps = walkSteps(start, AROUND);
      const figure = draw(start, steps);
      const marks = Array.from({ length: AROUND }, (_, i) => placeOf(figure, markAt(i))!);
      const wide = gap([0.2, 0.1], edge);
      marks.forEach((m, i) => {
        expect(gap(m, marks[(i + 1) % AROUND])).toBeCloseTo(wide, 9);
        for (const n of marks.slice(i + 1)) expect(gap(m, n)).toBeGreaterThan(wide * 0.99);
      });
    }
  });
  it("says how two circles meet", () => {
    const pairs = [
      [1, 1],
      [2, 2],
      [2.1, 2.1],
      [4.5, 0.4],
      [4.5, 0.5],
      [3, 2],
      [1, 3],
    ];
    expect(pairs.map(([a, b]) => meeting(4, a, b))).toEqual([
      "apart",
      "touch",
      "twice",
      "within",
      "touch",
      "twice",
      "touch",
    ]);
  });
  it("moves B so that a corner placed by eye is plainly wrong, and stays on the board", () => {
    const start = segmentStart(3);
    const [a, b] = start.points;
    for (const side of [0.866, -0.866]) {
      const corner = [(a[0] + b[0]) / 2 - side * (b[1] - a[1]), (a[1] + b[1]) / 2 + side * (b[0] - a[0])] as const;
      const to = carryOff(start.points, corner);
      expect(Math.max(...to.map(Math.abs))).toBeLessThan(REACH);
      const long = [gap(a, to), gap(a, corner), gap(to, corner)];
      expect(Math.max(...long) / Math.min(...long)).toBeGreaterThan(1.3);
    }
  });
});
