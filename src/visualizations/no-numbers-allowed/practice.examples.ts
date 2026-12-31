import type { Slip, Step } from "../../core/constructions";
import { definePracticeExamples } from "../../core/practice";
import practice, { type Built, type ReviewProblem } from "./practice";
import type { Task } from "./same";

/*
 * practice.ts finds what's wrong by looking for a repair, and measures lengths. This knows what each step of a right
 * construction has to be, and works places out by turning.
 */

type XY = readonly [number, number];
type Pair = readonly [number, number];
const circle = (center: number, [a, b]: Pair): Step => ({ make: "circle", center, width: [a, b] });
const cross = (a: number, b: number, which: 0 | 1): Step => ({ make: "cross", of: [a, b], which });

const long = (a: XY, b: XY) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const angle = (a: XY, b: XY) => Math.atan2(b[1] - a[1], b[0] - a[0]);
const out = (from: XY, turn: number, far: number): XY => [
  from[0] + far * Math.cos(turn),
  from[1] + far * Math.sin(turn),
];
const same = (a: XY, b: XY) => long(a, b) < 1e-6;

/** Every right place for each task. */
export function places(task: Task, points: readonly XY[]): XY[] {
  const [a, b, c, d, e, f] = points;
  switch (task) {
    case "equal":
      return [1, -1].map((side) => out(a, angle(a, b) + (side * Math.PI) / 3, long(a, b)));
    case "copy":
      return [out(c, angle(c, d), long(a, b))];
    case "join":
      return [out(e, angle(e, f), long(a, b) + long(c, d))];
    case "double":
      return [[2 * b[0] - a[0], 2 * b[1] - a[1]]];
    case "triple":
      return [[3 * b[0] - 2 * a[0], 3 * b[1] - 2 * a[1]]];
    case "triangle": {
      // The law of cosines.
      const [ab, ac, bc] = [long(a, b), long(c, d), long(e, f)];
      const turn = Math.acos((ab * ab + ac * ac - bc * bc) / (2 * ab * ac));
      return [1, -1].map((side) => out(a, angle(a, b) + side * turn, ac));
    }
  }
}

/** One right way to do each, and the number of the point it ends at. */
const WAYS: Record<Task, { steps: Step[]; answer: number }> = {
  equal: { steps: [circle(1, [0, 1]), circle(0, [0, 1]), cross(3, 4, 0)], answer: 5 },
  copy: { steps: [circle(2, [1, 0]), cross(5, 6, 1)], answer: 7 },
  // The second length first.
  join: { steps: [circle(4, [2, 3]), cross(8, 9, 1), circle(10, [0, 1]), cross(8, 11, 1)], answer: 12 },
  double: { steps: [circle(1, [1, 0]), cross(2, 3, 1)], answer: 4 },
  // Doubled first, and then a circle around B out to there.
  triple: { steps: [circle(1, [0, 1]), cross(2, 3, 1), circle(1, [0, 4]), cross(2, 5, 1)], answer: 6 },
  triangle: { steps: [circle(1, [4, 5]), circle(0, [2, 3]), cross(9, 10, 1)], answer: 11 },
};

/** The bad step, found by comparing each one with what it has to be. */
export function badStep({ task, steps }: ReviewProblem): { step: number; reason: Slip } {
  const eyed = steps.findIndex((s) => "at" in s);
  if (eyed >= 0) return { step: eyed, reason: "by-eye" };
  const text = (w: Pair) => [...w].sort().join();
  const circles = steps.flatMap((s, i) => (s.make === "circle" ? [{ ...s, i }] : []));
  const widths = task === "triangle" ? ["2,3", "4,5"] : ["0,1", "2,3"];
  if (task === "triangle") {
    for (const [n, { center, width, i }] of circles.entries()) {
      if (center !== n) return { step: i, reason: "wrong-center" };
      if (text(width) !== widths[n]) return { step: i, reason: "changed-width" };
    }
  } else {
    // One circle for each length, in either order. The first goes around E, and the second around the new point.
    const [one, two] = circles;
    const bad = circles.find((c) => !widths.includes(text(c.width)));
    if (bad) return { step: bad.i, reason: "changed-width" };
    if (one.center !== 4) return { step: one.i, reason: "wrong-center" };
    if (two.center !== 10) return { step: two.i, reason: "wrong-center" };
  }
  return {
    step: steps.findIndex((s) => s.make === "cross" && (task === "triangle" ? s.of[0] < 9 : s.which === 0)),
    reason: "wrong-crossing",
  };
}

const built = (points: readonly XY[], steps: Step[], answer: number): Built => ({
  points: points.map(([x, y]) => [x, y] as const),
  steps,
  answer: [answer],
});

function wrongBuilds(task: Task, points: readonly XY[]): { response: Built; mistake: string }[] {
  const wrong = (mistake: string, steps: Step[], answer: number) => ({
    mistake,
    response: built(points, steps, answer),
  });
  const first = { equal: 3, copy: 6, join: 9, double: 3, triple: 3, triangle: 9 }[task];
  const always = [
    wrong("by-eye", [{ make: "free", at: places(task, points)[0] }], first),
    wrong("not-that-point", [], 1),
  ];
  switch (task) {
    case "copy":
      return [
        ...always,
        wrong("wrong-crossing", [circle(2, [0, 1]), cross(5, 6, 0)], 7),
        wrong("wrong-center", [circle(3, [0, 1]), cross(5, 6, 1)], 7),
      ];
    case "join":
      return [
        ...always,
        wrong("not-that-point", [circle(4, [0, 1]), cross(8, 9, 1)], 10),
        wrong("wrong-crossing", [circle(4, [0, 1]), cross(8, 9, 1), circle(10, [2, 3]), cross(8, 11, 0)], 12),
      ];
    case "triple":
      return [...always, wrong("not-that-point", [circle(1, [0, 1]), cross(2, 3, 1)], 4)];
    case "triangle": {
      const [ab, ac] = [long(points[0], points[1]), long(points[2], points[3])];
      const twice = wrong("changed-width", [circle(0, [2, 3]), circle(1, [2, 3]), cross(9, 10, 1)], 11);
      return [
        ...always,
        wrong("swapped-lengths", [circle(0, [4, 5]), circle(1, [2, 3]), cross(9, 10, 1)], 11),
        // Two circles this wide have to reach each other.
        ...(2 * ac > ab + 0.01 ? [twice] : []),
      ];
    }
    default:
      return always;
  }
}

export default definePracticeExamples(practice, {
  solve(problem) {
    if (problem.kind === "review") return { spotted: badStep(problem) };
    const { steps, answer } = WAYS[problem.task];
    return built(problem.points, steps, answer);
  },
  wrong(problem) {
    if (problem.kind === "build") return wrongBuilds(problem.task, problem.points);
    const { step, reason } = badStep(problem);
    return [
      ...problem.reasons
        .filter((r) => r !== reason)
        .map((r) => ({ response: { spotted: { step, reason: r } }, mistake: "misnamed-the-mistake" })),
      ...problem.steps.flatMap((_, i) =>
        i === step ? [] : [{ response: { spotted: { step: i, reason } }, mistake: "picked-a-correct-step" }],
      ),
    ];
  },
  misfit(problem) {
    const { task, points } = problem;
    const ends = places(task, points);
    if (ends.some((p) => p.some(Number.isNaN))) return "can't be done";
    if (!ends.some((p) => p.every((n) => Math.abs(n) <= 4.61))) return "the answer is off the board";
    if (ends.some((p) => points.some((q) => same(p, q)))) return "the answer is already there";
    for (const [i, p] of points.entries())
      if (points.slice(i + 1).some((q) => long(p, q) < 1.19)) return "two points are too close to tap";
    if (problem.kind === "review") {
      if (problem.steps.length < 3) return "too few steps to choose from";
      if (new Set(problem.reasons).size !== 3) return "the same reason twice";
    }
    return null;
  },
});
