import type { Slip, Step } from "../../core/constructions";
import { definePracticeExamples } from "../../core/practice";
import practice, { type Built, type ReviewProblem } from "./practice";
import type { BuiltTask, Task } from "./work";

/*
 * practice.ts finds what's wrong by looking for a repair, and measures lengths. This knows what each step of a right
 * construction has to be, and works places out by turning.
 */

type XY = readonly [number, number];
type Pair = readonly [number, number];
const circle = (center: number, [a, b]: Pair): Step => ({ make: "circle", center, width: [a, b] });
const cross = (a: number, b: number, which: 0 | 1 | { not: number }): Step => ({ make: "cross", of: [a, b], which });

const long = (a: XY, b: XY) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const angle = (a: XY, b: XY) => Math.atan2(b[1] - a[1], b[0] - a[0]);
const out = (from: XY, turn: number, far: number): XY => [
  from[0] + far * Math.cos(turn),
  from[1] + far * Math.sin(turn),
];
const same = (a: XY, b: XY) => long(a, b) < 1e-6;

const mid = (a: XY, b: XY): XY => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
/** Where the line CD is as far from A as from B. Halves the stretch it must be in, over and over. */
function even(a: XY, b: XY, c: XY, d: XY): XY {
  const nearer = (t: number) => long(a, along(t)) - long(b, along(t));
  const along = (t: number) => out(c, angle(c, d), t);
  let [low, high] = [-30, 30];
  const rising = nearer(high) > nearer(low);
  for (let i = 0; i < 80; i++) {
    const t = (low + high) / 2;
    if (nearer(t) > 0 === rising) high = t;
    else low = t;
  }
  return along((low + high) / 2);
}
/** Whether a place is right. Anywhere on the line that cuts an angle in half will do, except its corner. */
export function isPlace(task: Task, points: readonly XY[], at: XY): boolean {
  const [a, b, c, d, e] = points;
  /** Whether going from here to there is a certain turn from a direction, or straight back the other way. */
  const heads = (from: XY, turn: number, ways: readonly number[]) =>
    !same(from, at) && ways.some((w) => long(out(from, turn + w, long(from, at)), at) < 1e-6);
  if (task === "upright" || task === "upright-by") return heads(a, angle(a, b), [Math.PI / 2, -Math.PI / 2]);
  if (task === "parallel") return heads(c, angle(a, b), [0, Math.PI]);
  if (task === "copy-angle") {
    const open = angle(a, c) - angle(a, b);
    return heads(d, angle(d, e), [open, -open]);
  }
  if (task !== "half-angle") return places(task, points).some((p) => same(p, at));
  const apart = (x: number, y: number) => Math.abs(Math.sin((x - y) / 2));
  const [toB, toC, toMe] = [angle(a, b), angle(a, c), angle(a, at)];
  const back = toMe + Math.PI;
  return (
    !same(a, at) &&
    [toMe, back].some((t) => apart(t, toB) - apart(t, toC) < 1e-6 && apart(t, toC) - apart(t, toB) < 1e-6)
  );
}

/** B, turned around A by some of the equal parts of a whole turn. */
const around = ([a, b]: readonly XY[], turns: readonly number[], parts: number) =>
  turns.map((n) => out(a, angle(a, b) + (n * 2 * Math.PI) / parts, long(a, b)));
/** Every right place for each task, or some of them when only the direction matters. */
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
    case "middle":
    case "middle-by":
      return [mid(a, b)];
    case "quarter":
      return [mid(a, mid(a, b))];
    case "half-angle":
      // As far along AC as B is along AB, and then the far corner of the rhombus.
      return [out(b, angle(a, c), long(a, b))];
    case "fair":
      return [even(a, b, c, d)];
    case "fair-by":
      return [even(a, b, e, f)];
    case "upright":
    case "upright-by":
      return [1, -1].map((side) => out(a, angle(a, b) + (side * Math.PI) / 2, long(a, b)));
    case "drop":
      return [out(a, angle(a, b), long(a, c) * Math.cos(angle(a, c) - angle(a, b)))];
    case "copy-angle": {
      const open = angle(a, c) - angle(a, b);
      return [1, -1].map((side) => out(d, angle(d, e) + side * open, long(a, b)));
    }
    case "parallel":
    case "parallel-by":
      return [out(c, angle(a, b), long(a, b))];
    case "hexagon":
      return around(points, [1, 2, 3, 4, 5], 6);
    case "third":
      return around(points, [1, 2], 3);
    case "square":
    case "square-by":
      return around(points, [1, 2, 3], 4);
    case "eighth":
      return around(points, [1, -1], 8);
  }
}

const line = (a: number, b: number): Step => ({ make: "line", through: [a, b] });
/** Two circles through each other's centers, both places they cross, and the line through those. */
const halved = (a: number, b: number, first: number): Step[] => [
  circle(a, [a, b]),
  circle(b, [b, a]),
  cross(first, first + 1, 0),
  cross(first, first + 1, 1),
  line(first + 2, first + 3),
];
/** The steps, and the number of the point they end at, or of every corner. */
export interface Way {
  steps: Step[];
  answer: number | number[];
}
/** One right way to do each. */
const WAYS: Record<Exclude<BuiltTask, "copy-angle" | "parallel">, Way> = {
  equal: { steps: [circle(1, [0, 1]), circle(0, [0, 1]), cross(3, 4, 0)], answer: 5 },
  copy: { steps: [circle(2, [1, 0]), cross(5, 6, 1)], answer: 7 },
  // The second length first.
  join: { steps: [circle(4, [2, 3]), cross(8, 9, 1), circle(10, [0, 1]), cross(8, 11, 1)], answer: 12 },
  double: { steps: [circle(1, [1, 0]), cross(2, 3, 1)], answer: 4 },
  // Doubled first, and then a circle around B out to there.
  triple: { steps: [circle(1, [0, 1]), cross(2, 3, 1), circle(1, [0, 4]), cross(2, 5, 1)], answer: 6 },
  triangle: { steps: [circle(1, [4, 5]), circle(0, [2, 3]), cross(9, 10, 1)], answer: 11 },
  middle: { steps: [...halved(0, 1, 3), cross(2, 7, 0)], answer: 8 },
  quarter: { steps: [...halved(0, 1, 3), cross(2, 7, 0), ...halved(0, 8, 9), cross(2, 13, 0)], answer: 14 },
  "half-angle": {
    steps: [circle(0, [0, 1]), cross(4, 5, 1), circle(1, [0, 1]), circle(6, [0, 6]), cross(7, 8, { not: 0 })],
    answer: 9,
  },
  fair: { steps: [...halved(0, 1, 6), cross(5, 10, 0)], answer: 11 },
  upright: {
    steps: [circle(0, [0, 1]), cross(2, 3, 0), circle(1, [1, 4]), circle(4, [1, 4]), cross(5, 6, 1)],
    answer: 7,
  },
  drop: {
    steps: [circle(0, [0, 2]), circle(1, [1, 2]), cross(4, 5, { not: 2 }), line(2, 6), cross(3, 7, 0)],
    answer: 8,
  },
  // Both corners beside B, the one straight across, and both beside that.
  hexagon: {
    steps: [
      line(0, 1),
      cross(2, 3, { not: 1 }),
      circle(1, [1, 0]),
      cross(2, 5, 0),
      cross(2, 5, 1),
      circle(4, [4, 0]),
      cross(2, 8, 0),
      cross(2, 8, 1),
    ],
    answer: [7, 4, 6, 10, 9],
  },
  third: {
    steps: [line(0, 1), cross(2, 3, { not: 1 }), circle(4, [4, 0]), cross(2, 5, 0), cross(2, 5, 1)],
    answer: [6, 7],
  },
  square: {
    steps: [line(0, 1), cross(2, 3, { not: 1 }), { make: "halve", between: [1, 4] }, cross(2, 5, 0), cross(2, 5, 1)],
    answer: [4, 6, 7],
  },
  eighth: {
    steps: [
      line(0, 1),
      cross(2, 3, { not: 1 }),
      { make: "halve", between: [1, 4] },
      cross(2, 5, 0),
      { make: "split", corner: 0, sides: [1, 6] },
      cross(2, 7, 1),
    ],
    answer: 8,
  },
};
/** Which side of the line from one place to another a third is on: 1 for the left. */
const sideOf = (from: XY, to: XY, at: XY): 0 | 1 => (Math.sin(angle(from, at) - angle(from, to)) > 0 ? 1 : 0);
/** The same for the two where the crossing to use depends on where things are. */
function wayTo(task: BuiltTask, points: readonly XY[]): Way {
  const [, b, c, d, e] = points;
  if (task === "parallel")
    return {
      steps: [circle(2, [0, 1]), circle(1, [0, 2]), cross(4, 5, sideOf(c, b, places(task, points)[0]))],
      answer: 6,
    };
  if (task !== "copy-angle") return WAYS[task];
  // Whichever way there's more room.
  const [best] = places(task, points).sort((p, q) => Math.max(...p.map(Math.abs)) - Math.max(...q.map(Math.abs)));
  const steps = [circle(0, [0, 1]), cross(6, 8, 1), circle(3, [0, 1]), cross(7, 10, 1), circle(11, [1, 9])];
  return { steps: [...steps, cross(10, 12, sideOf(d, e, best))], answer: 13 };
}

/** The bad step, found by comparing each one with what it has to be. */
export function badStep({ task, steps }: ReviewProblem): { step: number; reason: Slip } {
  const eyed = steps.findIndex((s) => "at" in s);
  if (eyed >= 0) return { step: eyed, reason: "by-eye" };
  if (task === "third") return badTriangle(steps);
  if (task === "square-by") return badSquareIn(steps);
  if (isHalving(task)) return badHalving(task, steps);
  if (task === "upright-by" || task === "copy-angle" || task === "parallel-by") return badSquare(task, steps);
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

const isHalving = (task: Task) => ["middle-by", "fair-by", "half-angle"].includes(task);
/** The bad step in level 2, where every circle must be one width, and which centers are right is known. */
function badHalving(task: Task, steps: readonly Step[]): { step: number; reason: Slip } {
  const turning = task === "half-angle";
  const width = turning ? "0,1" : "2,3";
  const first = { "half-angle": 5, "middle-by": 6, "fair-by": 9 }[task as "fair-by"];
  // For an angle: around A, and then around B and the point just found. Otherwise around A and B. In either order.
  const needed = turning ? [1, first + 1] : [0, 1];
  const circles = steps.flatMap((s, i) => (s.make === "circle" ? [{ ...s, i }] : []));
  const wide = circles.find((c) => [...c.width].sort().join() !== width);
  if (wide) return { step: wide.i, reason: "changed-width" };
  if (turning && circles[0].center !== 0) return { step: circles[0].i, reason: "wrong-center" };
  const astray = circles.slice(turning ? 1 : 0).find((c) => !needed.includes(c.center));
  if (astray) return { step: astray.i, reason: "wrong-center" };
  return { step: steps.findLastIndex((s) => s.make === "cross"), reason: "wrong-crossing" };
}

/** The bad step in level 3, where every circle has a job, so its center and width are known. */
function badSquare(task: Task, steps: readonly Step[]): { step: number; reason: Slip } {
  const first = task === "copy-angle" ? 8 : task === "upright-by" ? 6 : 5;
  const circles = steps.flatMap((s, i) => (s.make === "circle" ? [{ ...s, id: first + i }] : []));
  /** The first point marked on a given line, and the circle it was found with. */
  const found = (on: number) => {
    const i = steps.findIndex((s) => s.make === "cross" && s.of[0] === on);
    const step = steps[i];
    return { point: first + i, by: circles.find((c) => step?.make === "cross" && c.id === step.of[1])! };
  };
  const jobs: { id: number; center: number; width: Pair }[] = [];
  if (task === "parallel-by") {
    // One around C and one around B. If either is somewhere else, it's the one that's missing.
    for (const { id, center } of circles) {
      const forC = center === 2 || (center !== 1 && !circles.some((c) => c.center === 2));
      jobs.push(forC ? { id, center: 2, width: [0, 1] } : { id, center: 1, width: [0, 2] });
    }
  } else if (task === "upright-by") {
    const mark = found(4);
    jobs.push({ id: mark.by.id, center: 0, width: [0, 1] });
    const pair = circles.filter((c) => c !== mark.by);
    for (const [i, { id, center }] of pair.entries()) {
      const right = [1, mark.point].includes(center);
      const other = pair[1 - i].center === 1 ? mark.point : 1;
      jobs.push({ id, center: right ? center : other, width: [2, 3] });
    }
  } else {
    const [side, base] = [found(6), found(7)];
    jobs.push({ id: side.by.id, center: 0, width: [0, 1] }, { id: base.by.id, center: 3, width: [0, 1] });
    jobs.push({ id: circles[2].id, center: base.point, width: [1, side.point] });
  }
  for (const { id, center, width } of jobs) {
    const has = circles.find((c) => c.id === id)!;
    if (has.center !== center) return { step: id - first, reason: "wrong-center" };
    if (!width.every((n) => has.width.includes(n))) return { step: id - first, reason: "changed-width" };
  }
  return { step: steps.findLastIndex((s) => s.make === "cross"), reason: "wrong-crossing" };
}

/** The bad step for a triangle in a circle: two circles as wide as AB, and then one as wide as from B to its second corner. */
function badTriangle(steps: readonly Step[]): { step: number; reason: Slip } {
  const at = (make: Step["make"]) => steps.flatMap((s, i) => (s.make === make ? [i] : []));
  const [, second] = at("cross");
  const last = steps[at("circle")[2]];
  const wrongTwo = steps[second];
  // Its second corner has to be on the given circle.
  if (wrongTwo.make === "cross" && !wrongTwo.of.includes(2)) return { step: second, reason: "wrong-crossing" };
  if (last.make !== "circle") throw new Error("Not a circle");
  const two = 3 + second;
  if (![1, two].includes(last.center)) return { step: at("circle")[2], reason: "wrong-center" };
  if (![1, two].every((n) => last.width.includes(n))) return { step: at("circle")[2], reason: "changed-width" };
  return { step: at("cross")[2], reason: "wrong-crossing" };
}
/** For a square in a circle: two circles as wide as BC, around B and C, and then one around B as wide as a side. */
function badSquareIn(steps: readonly Step[]): { step: number; reason: Slip } {
  const circles = steps.flatMap((s, i) => (s.make === "circle" ? [{ ...s, i }] : []));
  const astray = circles.find((c) => c.center === 0);
  if (astray) return { step: astray.i, reason: "wrong-center" };
  const side = circles[2];
  // The third corner was marked just before it.
  if (!side.width.includes(4 + side.i - 1)) return { step: side.i, reason: "changed-width" };
  return { step: steps.length - 1, reason: "wrong-crossing" };
}

const built = (points: readonly XY[], steps: Step[], answer: number | readonly number[]): Built => ({
  points: points.map(([x, y]) => [x, y] as const),
  steps,
  answer: [answer].flat(),
});

function wrongBuilds(task: BuiltTask, points: readonly XY[]): { response: Built; mistake: string }[] {
  const wrong = (mistake: string, steps: Step[], answer: number | readonly number[]) => ({
    mistake,
    response: built(points, steps, answer),
  });
  const first = {
    equal: 3,
    copy: 6,
    join: 9,
    double: 3,
    triple: 3,
    triangle: 9,
    middle: 3,
    quarter: 3,
    "half-angle": 5,
    fair: 6,
    upright: 3,
    drop: 4,
    "copy-angle": 8,
    parallel: 4,
    hexagon: 3,
    third: 3,
    square: 3,
    eighth: 3,
  }[task];
  const corners = { hexagon: 5, third: 2, square: 3 }[task as "square"] ?? 1;
  const always = [
    wrong(
      "by-eye",
      places(task, points)
        .slice(0, corners)
        .map((at) => ({ make: "free", at })),
      Array.from({ length: corners }, (_, i) => first + i),
    ),
    ...(corners > 1 ? [] : [wrong("not-that-point", [], 1)]),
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
    case "middle":
      return [...always, wrong("even-but-elsewhere", [circle(0, [0, 1]), circle(1, [0, 1]), cross(3, 4, 0)], 5)];
    case "fair":
      return [...always, wrong("even-but-elsewhere", [...halved(0, 1, 6), cross(4, 10, 0)], 11)];
    case "quarter":
      return [...always, wrong("not-that-point", [...halved(0, 1, 3), cross(2, 7, 0)], 8)];
    case "half-angle":
      return [
        ...always,
        // Halfway between B and C, though they aren't the same distance from A.
        wrong("uneven-sides", [...halved(1, 2, 5)], 7),
      ];
    case "hexagon": {
      const { steps, answer } = WAYS.hexagon;
      // One corner twice, and the one across from B never.
      return [...always, wrong("not-those-corners", steps, [(answer as number[])[0], 7, 6, 10, 9])];
    }
    case "third":
      return [
        ...always,
        wrong("one-step-corners", [circle(1, [0, 1]), cross(2, 3, 0), cross(2, 3, 1)], [4, 5]),
        // The last circle went back to being as wide as AB.
        wrong(
          "changed-width",
          [
            circle(1, [0, 1]),
            cross(2, 3, 0),
            circle(4, [0, 1]),
            cross(2, 5, { not: 1 }),
            circle(1, [0, 4]),
            cross(2, 7, { not: 6 }),
          ],
          [6, 8],
        ),
      ];
    case "square":
      return [
        ...always,
        wrong(
          "not-square",
          [line(0, 1), cross(2, 3, { not: 1 }), circle(1, [0, 1]), cross(2, 5, 0), line(0, 6), cross(2, 7, { not: 6 })],
          [4, 6, 8],
        ),
      ];
    case "eighth":
      return [...always, wrong("quarter-not-eighth", WAYS.eighth.steps.slice(0, 4), 6)];
    case "upright":
      return [
        ...always,
        // Straight up from the middle of AB, and not from A.
        wrong("even-not-upright", [circle(0, [0, 1]), circle(1, [0, 1]), cross(3, 4, 0)], 5),
        // The second circle has gone back to being as wide as AB.
        wrong(
          "changed-width",
          [circle(0, [0, 1]), cross(2, 3, 0), circle(1, [1, 4]), circle(4, [0, 1]), cross(5, 6, 0)],
          7,
        ),
      ];
    case "drop":
      return [
        ...always,
        wrong("across-not-on-line", [circle(0, [0, 2]), circle(1, [1, 2]), cross(4, 5, { not: 2 })], 6),
      ];
    case "copy-angle": {
      const begin = [circle(0, [0, 1]), cross(6, 8, 1), circle(3, [0, 1]), cross(7, 10, 1)];
      return [
        ...always,
        // Kept the first width, which always makes the same angle.
        wrong("changed-width", [...begin, circle(11, [0, 1]), cross(10, 12, 0)], 13),
        wrong("wrong-crossing", [...begin, circle(11, [1, 9]), cross(7, 12, 1)], 13),
      ];
    }
    case "parallel": {
      const [a, b, c] = points;
      const other = (1 - sideOf(c, b, places(task, points)[0])) as 0 | 1;
      const twice = wrong(
        "changed-width",
        [circle(2, [0, 1]), circle(1, [0, 1]), cross(4, 5, (1 - other) as 0 | 1)],
        6,
      );
      return [
        ...always,
        wrong("wrong-crossing", [circle(2, [0, 1]), circle(1, [0, 2]), cross(4, 5, other)], 6),
        // Two circles this wide have to reach each other.
        ...(2 * long(a, b) > long(b, c) + 0.01 ? [twice] : []),
      ];
    }
    default:
      return always;
  }
}

export default definePracticeExamples(practice, {
  solve(problem) {
    if (problem.kind === "review") return { spotted: badStep(problem) };
    const { steps, answer } = wayTo(problem.task, problem.points);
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
