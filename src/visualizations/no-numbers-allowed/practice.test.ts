import { describe, expect, it } from "vitest";
import { draw, fits, MOST_STEPS, type Step } from "../../core/constructions";
import examples, { badStep, places } from "./practice.examples";
import practice, {
  flawIn,
  readProblem,
  startFor,
  writeProblem,
  type BuildProblem,
  type ReviewProblem,
  type RulerProblem,
} from "./practice";
import { TASKS, type Task } from "./same";
import { placeOf } from "./tasks";

const make = (mode: string, seeds: number) =>
  Array.from({ length: seeds }, (_, seed) => practice.generate({ seed, level: 1, count: 6, mode })).flat();
const builds = make("solve", 12) as BuildProblem[];
const reviews = make("spot", 60) as ReviewProblem[];

const circle = (center: number, a: number, b: number): Step => ({ make: "circle", center, width: [a, b] });
const line = (a: number, b: number): Step => ({ make: "line", through: [a, b] });
const cross = (a: number, b: number, which: 0 | 1 | { not: number }): Step => ({ make: "cross", of: [a, b], which });
const send = (problem: RulerProblem, steps: Step[], answer: number, points = problem.points) =>
  practice.check(problem, practice.parseResponse(JSON.parse(JSON.stringify({ points, steps, answer: [answer] })))!);

/** A second way to do each task, unlike the first. */
const ANOTHER: Record<Task, { steps: Step[]; answer: number }> = {
  equal: { steps: [circle(0, 0, 1), circle(1, 1, 0), cross(3, 4, 1)], answer: 5 },
  // Euclid's own way to copy a length, for a compass that closes when it's lifted.
  copy: {
    steps: [
      circle(0, 0, 2),
      circle(2, 0, 2),
      cross(6, 7, 1),
      line(8, 0),
      line(8, 2),
      circle(0, 0, 1),
      cross(9, 11, 1),
      circle(8, 8, 12),
      cross(10, 13, 1),
      circle(2, 2, 14),
      cross(5, 15, 1),
    ],
    answer: 16,
  },
  join: { steps: [circle(4, 0, 1), cross(8, 9, 1), circle(10, 2, 3), cross(8, 11, 1)], answer: 12 },
  // Three steps around the circle, without using the ray.
  double: {
    steps: [
      circle(1, 0, 1),
      circle(0, 0, 1),
      cross(3, 4, 0),
      circle(5, 0, 1),
      cross(3, 6, { not: 0 }),
      circle(7, 0, 1),
      cross(3, 8, { not: 5 }),
    ],
    answer: 9,
  },
  triple: { steps: [circle(1, 0, 1), cross(2, 3, 1), circle(4, 0, 1), cross(2, 5, 1)], answer: 6 },
  triangle: { steps: [circle(0, 2, 3), circle(1, 4, 5), cross(9, 10, 0)], answer: 11 },
};

describe("building at level 1", () => {
  it.each(TASKS)("%s: two different ways are right, wherever the points were dragged", (task) => {
    const problems = builds.filter((p) => p.task === task);
    expect(problems.length).toBeGreaterThan(5);
    for (const p of problems) {
      const usual = examples.solve(p) as { steps: Step[]; answer: number[] };
      for (const { steps, answer } of [ANOTHER[task], { ...usual, answer: usual.answer[0] }]) {
        expect(fits(startFor(p), steps, [answer])).toBe(true);
        expect(send(p, steps, answer), `${task} ${JSON.stringify(p.points)}`).toMatchObject({ correct: true });
        const moved = p.points.map(([x, y], i) => [x + 0.13 * i, y - 0.07 * i] as const);
        expect(send(p, steps, answer, moved)).toMatchObject({ correct: true });
        const at = placeOf(draw(startFor(p), steps), answer)!;
        expect(Math.min(...places(task, p.points).map((q) => Math.hypot(q[0] - at[0], q[1] - at[1])))).toBeLessThan(
          1e-6,
        );
      }
    }
  });
  it("turns down a point that's right only in the picture", () => {
    for (const p of builds) {
      const first = p.points.length + startFor(p).shapes.length;
      const at = places(p.task, p.points)[0];
      expect(send(p, [{ make: "free", at }], first)).toMatchObject({ correct: false, mistake: "by-eye" });
      // A circle as wide as to a point placed by eye.
      const steps = [{ make: "free", at } as const, circle(0, 0, first), cross(p.points.length, first + 1, 1)];
      if (p.task === "double" || p.task === "triple")
        expect(send(p, steps, first + 2)).toMatchObject({ correct: false, mistake: "by-eye" });
    }
  });
  it("names the wrong width and the wrong center", () => {
    for (const p of builds.filter((p) => p.task === "triangle")) {
      const both = (a: Step, b: Step) => send(p, [a, b, cross(9, 10, 1)], 11);
      // When these circles don't cross there's no point to send.
      const made = (a: Step, b: Step) => draw(startFor(p), [a, b, cross(9, 10, 1)])[11] !== null;
      const [width, center] = [
        [circle(0, 2, 3), circle(1, 2, 3)],
        [circle(0, 2, 3), circle(4, 4, 5)],
      ];
      if (made(width[0], width[1]))
        expect(both(width[0], width[1])).toMatchObject({ correct: false, mistake: "changed-width" });
      if (made(center[0], center[1]))
        expect(both(center[0], center[1])).toMatchObject({ correct: false, mistake: "wrong-center" });
    }
  });
  it("refuses junk, and answers quickly however long the construction is", () => {
    const [p] = builds;
    for (const raw of [null, 4, {}, { points: [], steps: [] }, { points: [[0, "1"]], steps: [], answer: [0] }])
      expect(practice.parseResponse(raw)).toBeNull();
    expect(send(p, [], 0, [])).toMatchObject({ correct: false });
    expect(send(p, [circle(40, 0, 1)], 3)).toMatchObject({ correct: false });
    // The two given points in one place, which would make every length equal.
    expect(
      send(
        p,
        [],
        0,
        p.points.map(() => [0, 0] as const),
      ),
    ).toMatchObject({ correct: false });
    const equal = builds.find((b) => b.task === "equal")!;
    const busy: Step[] = [circle(0, 0, 1), circle(1, 0, 1), cross(3, 4, 1)];
    for (let id = 6; busy.length < MOST_STEPS - 1; id += 2)
      busy.push(circle(id - 1, 0, 1), cross(id - 2, id, { not: busy.length > 4 ? id - 3 : 0 }));
    const began = performance.now();
    send(equal, busy, 3 + busy.length - 1);
    expect(performance.now() - began).toBeLessThan(1500);
  });
});

describe("a classmate's construction at level 1", () => {
  it("has one bad step, the same one however it's found", () => {
    for (const p of reviews) {
      const { step, slip, instead } = flawIn(p);
      expect({ step, reason: slip }, JSON.stringify(p)).toEqual(badStep(p));
      expect(instead === null).toBe(slip === "by-eye");
      expect(p.reasons).toContain(slip);
    }
  });
  it("shares out where the mistake is, and which kind, so guessing doesn't pay", () => {
    const most = (keys: unknown[]) => Math.max(...keys.map((k) => keys.filter((x) => x === k).length)) / keys.length;
    expect(most(reviews.map((p) => flawIn(p).step))).toBeLessThan(0.45);
    expect(most(reviews.map((p) => flawIn(p).slip))).toBeLessThan(0.3);
    for (const task of ["join", "triangle"])
      expect(most(reviews.filter((p) => p.task === task).map((p) => flawIn(p).slip))).toBeLessThan(0.4);
  });
});

describe("problems in share links", () => {
  it("come back the same", () => {
    for (const p of [...builds, ...reviews.slice(0, 60)]) expect(readProblem(writeProblem(p))).toEqual(p);
  });
  it("are refused once they've been changed", () => {
    const [p, r] = [builds[0], reviews.find((r) => flawIn(r).slip === "changed-width")!];
    const fixed = r.steps.with(flawIn(r).step, flawIn(r).instead!);
    for (const x of [
      { ...p, points: p.points.slice(1) },
      { ...p, points: p.points.map(() => [0, 0]) },
      { ...p, task: "toString" },
      { ...r, steps: fixed },
      { ...r, reasons: ["by-eye", "by-eye", "changed-width"] },
      { ...r, reasons: ["by-eye", "wrong-center", "wrong-crossing"] },
      { ...r, kind: "other" },
    ])
      expect(readProblem(JSON.stringify(x))).toBeNull();
    expect(readProblem("{")).toBeNull();
    expect(readProblem("null")).toBeNull();
  });
});
