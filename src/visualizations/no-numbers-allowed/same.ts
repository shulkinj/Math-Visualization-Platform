import {
  draw,
  fits,
  gap,
  givenCount,
  repairs,
  sameLength,
  samePlace,
  type Goal,
  type Slip,
  type Start,
  type Step,
  type XY,
} from "../../core/constructions";
import { pick } from "../../core/math/random";
import { equalSides, placeOf } from "./tasks";

/*
 * Level 1, Same length: everything here is a length carried from one place to another. Problems hold only the task's
 * name and where the given points are, so nothing about the answer is stored.
 */

export const TASKS = ["equal", "copy", "join", "double", "triple", "triangle"] as const;
export type Task = (typeof TASKS)[number];
/**
 * The tasks with a classmate's version. Both can go wrong in all four ways, so the task never hints at the mistake.
 * The others are too short, or have mistakes that could be put right in more than one way.
 */
export const REVIEWED = ["join", "triangle"] as const satisfies readonly Task[];

const segment = (a: number, b: number) => ({ make: "line", through: [a, b], extent: "segment" }) as const;
const SHAPES: Record<Task, Start["shapes"]> = {
  equal: [segment(0, 1)],
  copy: [segment(0, 1), { make: "line", through: [2, 3], extent: "line" }],
  join: [segment(0, 1), segment(2, 3), { make: "line", through: [4, 5], extent: "line" }],
  double: [{ make: "line", through: [0, 1], extent: "ray" }],
  triple: [{ make: "line", through: [0, 1], extent: "ray" }],
  triangle: [segment(0, 1), segment(2, 3), segment(4, 5)],
};
const COUNT: Record<Task, number> = { equal: 2, copy: 4, join: 6, double: 2, triple: 2, triangle: 6 };
export const startOf = (task: Task, points: readonly XY[]): Start => ({ points, shapes: SHAPES[task] });

/* ---- what's right ---- */

/** So far from one point, going towards another. */
const towards = (from: XY, to: XY, far: number): XY => {
  const share = far / gap(from, to);
  return [from[0] + share * (to[0] - from[0]), from[1] + share * (to[1] - from[1])];
};
/** The one place that's right, for a task that has only one. */
const only =
  (place: (p: readonly XY[]) => XY): Goal =>
  (figure, answer, size) => {
    const points = figure.flatMap((t) => (t?.kind === "point" ? [t.at] : []));
    const at = placeOf(figure, answer[0]);
    return answer.length === 1 && at !== null && samePlace(at, place(points), size);
  };
/** A corner as far from A as one length, and as far from B as another. Either side of AB will do. */
const cornerAt =
  ([a, b]: readonly [number, number], [c, d]: readonly [number, number]): Goal =>
  (figure, answer, size) => {
    const [p, q, corner, w, x, y, z] = [0, 1, answer[0], a, b, c, d].map((id) => placeOf(figure, id));
    if (answer.length !== 1 || !p || !q || !corner || !w || !x || !y || !z) return false;
    return sameLength(gap(p, corner), gap(w, x), size) && sameLength(gap(q, corner), gap(y, z), size);
  };
export const GOALS: Record<Task, Goal> = {
  equal: equalSides,
  copy: only(([a, b, c, d]) => towards(c, d, gap(a, b))),
  join: only(([a, b, c, d, e, f]) => towards(e, f, gap(a, b) + gap(c, d))),
  double: only(([a, b]) => towards(a, b, 2 * gap(a, b))),
  triple: only(([a, b]) => towards(a, b, 3 * gap(a, b))),
  triangle: cornerAt([2, 3], [4, 5]),
};
/** The triangle with its two lengths the wrong way around. */
export const SWAPPED = cornerAt([4, 5], [2, 3]);

/* ---- starts ---- */

/** Everything a student must reach is this near the middle, on a board that shows 5 each way. */
const EDGE = 4.6;
/** Far enough apart for a finger, on a phone. */
const APART = 1.2;
const onBoard = (at: XY) => at.every((n) => Math.abs(n) <= EDGE);

const near = (rand: () => number, low: number, high: number) => Math.round((low + rand() * (high - low)) * 10) / 10;
/** One of the eight ways to turn or flip the board. Adding 0 keeps −0 out, which a link would lose. */
function turned(rand: () => number, points: readonly XY[]): XY[] {
  const [swap, x, y] = [rand() < 0.5, rand() < 0.5 ? 1 : -1, rand() < 0.5 ? 1 : -1];
  return points.map(([p, q]) => (swap ? [x * q + 0, y * p + 0] : [x * p + 0, y * q + 0]));
}

function tryPoints(rand: () => number, task: Task): XY[] {
  const at = (x: readonly [number, number], y: readonly [number, number]): XY => [near(rand, ...x), near(rand, ...y)];
  const [upperLeft, upperRight] = [() => at([-4.4, -0.6], [1.7, 4.4]), () => at([0.6, 4.4], [1.7, 4.4])];
  switch (task) {
    case "equal":
      return [at([-2.4, 2.4], [-2.4, 2.4]), at([-2.4, 2.4], [-2.4, 2.4])];
    case "double":
    case "triple":
      return [at([-4.4, -1.5], [-4.4, 4.4]), at([-3.2, 1.5], [-4.4, 4.4])];
    case "copy":
      return [upperLeft(), at([-4.4, 4.4], [0.8, 4.4]), at([-4.4, 0], [-4.2, 0]), at([-3, 4.4], [-4.2, 0])];
    case "join":
      return [upperLeft(), upperLeft(), upperRight(), upperRight(), at([-4.4, -2], [-4.2, 0]), at([-3, 4], [-4.2, 0])];
    case "triangle":
      return [at([-3, 0], [-3, -1]), at([0, 3], [-3, -1]), upperLeft(), upperLeft(), upperRight(), upperRight()];
  }
}

/** Whether a start is one this level uses: it fits, nothing is crowded, and lengths that differ plainly differ. */
export function pointsFit(task: Task, points: readonly XY[]): boolean {
  if (points.length !== COUNT[task] || !points.every(onBoard)) return false;
  for (const [i, p] of points.entries()) for (const q of points.slice(i + 1)) if (gap(p, q) < APART) return false;
  const [a, b, c, d, e, f] = points;
  const long = gap(a, b);
  const differ = (...all: number[]) => all.every((x, i) => all.slice(i + 1).every((y) => Math.abs(x - y) >= 0.4));
  const clear = (at: XY) => points.every((p) => gap(p, at) >= 0.8);
  const between = (n: number, low: number, high: number) => n >= low && n <= high;
  switch (task) {
    case "equal":
      // Both whole circles fit.
      return between(long, 2, 3.4) && points.every((p) => p.every((n) => Math.abs(n) + long <= 4.95));
    case "double":
      return long >= 2 && onBoard(towards(a, b, 2 * long));
    case "triple":
      return long >= 1.5 && onBoard(towards(a, b, 3 * long));
    case "copy": {
      const end = towards(c, d, long);
      return between(long, 1.6, 4) && differ(long, gap(c, d)) && onBoard(end) && clear(end);
    }
    case "join": {
      const [one, two] = [long, gap(c, d)];
      // The first length can be either one.
      const ends = [one, two, one + two].map((far) => towards(e, f, far));
      const lengths = [one, two].every((n) => between(n, 1.5, 3.2));
      return lengths && differ(one, two, gap(e, f), one + two) && ends.every((x) => onBoard(x) && clear(x));
    }
    case "triangle": {
      const [one, two] = [gap(c, d), gap(e, f)];
      if (![long, one, two].every((n) => between(n, 1.7, 3.8)) || !differ(long, one, two)) return false;
      // They have to cross well, not just touch.
      if (long + 0.6 > one + two || one + 0.6 > long + two || two + 0.6 > long + one) return false;
      const made = draw(startOf(task, points), BOTH_CORNERS);
      const corners = [11, 12].map((id) => placeOf(made, id)!);
      return corners.some(onBoard) && corners.every(clear);
    }
  }
}

export function makePoints(rand: () => number, task: Task): XY[] | null {
  const points = turned(rand, tryPoints(rand, task));
  return pointsFit(task, points) ? points : null;
}

/* ---- a classmate's construction ---- */

const circle = (center: number, [a, b]: readonly [number, number]): Step => ({
  make: "circle",
  center,
  width: [a, b],
});
const crossing = (a: number, b: number, which: 0 | 1): Step => ({ make: "cross", of: [a, b], which });

/** Both circles of the triangle, and both places they cross, at numbers 11 and 12. */
const BOTH_CORNERS: readonly Step[] = [circle(0, [2, 3]), circle(1, [4, 5]), crossing(9, 10, 0), crossing(9, 10, 1)];

/** Every classmate's version of a task that goes wrong in one step. The last point made is what they were after. */
function versions(task: Task, points: readonly XY[]): Step[][] {
  const start = startOf(task, points);
  const first = givenCount(start);
  const eye = ([x, y]: XY): XY => [Math.round(x * 100) / 100 + 0, Math.round(y * 100) / 100 + 0];
  const [a, b, c, d, e, f] = points;
  const by = (of: number, at: XY): Step => ({ make: "on", of, at: eye(at) });

  if (task === "triangle") {
    const [sideA, sideB] = [
      [2, 3],
      [4, 5],
    ] as const;
    const ends = (corner: number): Step[] => [
      { make: "line", through: [0, corner] },
      { make: "line", through: [1, corner] },
    ];
    const made = draw(start, BOTH_CORNERS);
    return ([0, 1] as const).flatMap((which) => {
      const both = (one: Step, two: Step) => [one, two, crossing(first, first + 1, which), ...ends(first + 2)];
      const corner = placeOf(made, first + 2 + which)!;
      const [rightA, rightB] = [circle(0, sideA), circle(1, sideB)];
      return [
        [rightA, by(first, corner), ...ends(first + 1)],
        [rightB, by(first, corner), ...ends(first + 1)],
        both(rightA, circle(1, sideA)),
        both(circle(0, sideB), rightB),
        // The needle stayed where the length was measured.
        both(rightA, circle(4, sideB)),
        both(circle(2, sideA), rightB),
        [rightA, rightB, crossing(6, first, which), ...ends(first + 2)],
        [rightA, rightB, crossing(6, first + 1, which), ...ends(first + 2)],
      ];
    });
  }

  if (task !== "join") return [];
  // Two lengths along a line, one after the other.
  type Width = readonly [number, number];
  const along = (line: number, from: number, one: Width, two: Width) => ({
    mid: first + 1,
    go: (x: Step, m: 0 | 1, y: Step, n: 0 | 1) => [x, crossing(line, first, m), y, crossing(line, first + 2, n)],
    rightOne: circle(from, one),
    rightTwo: circle(first + 1, two),
  });
  const lengths = [
    { width: [0, 1] as const, far: gap(a, b) },
    { width: [2, 3] as const, far: gap(c, d) },
  ];
  return [lengths, [...lengths].reverse()].flatMap(([one, two]) => {
    const { mid, go, rightOne, rightTwo } = along(8, 4, one.width, two.width);
    return [
      go(rightOne, 1, circle(mid, [4, 5]), 1),
      go(circle(4, [4, 5]), 1, rightTwo, 1),
      // Measured between an end of one segment and an end of the other.
      go(circle(4, [0, 2]), 1, rightTwo, 1),
      go(circle(4, [1, 2]), 1, rightTwo, 1),
      go(rightOne, 1, circle(4, two.width), 1),
      go(rightOne, 1, circle(5, two.width), 1),
      go(circle(5, one.width), 1, rightTwo, 1),
      go(rightOne, 0, rightTwo, 1),
      go(rightOne, 1, rightTwo, 0),
      [by(8, towards(e, f, one.far)), circle(first, two.width), crossing(8, first + 1, 1)],
      [rightOne, crossing(8, first, 1), by(8, towards(e, f, one.far + two.far))],
    ];
  });
}

/** The point a classmate was after: the last one they made. */
export const madeFor = (start: Start, steps: readonly Step[]): number =>
  givenCount(start) + steps.findLastIndex((s) => s.make !== "line" && s.make !== "circle");

export interface Flaw {
  /** The bad step, from 0. */
  step: number;
  slip: Slip;
  /** What the step should have been. A point placed by eye needs more than one step in its place. */
  instead: Step | null;
}
/** The one step that's wrong, worked out by finding what would make it right. Null unless there's exactly one. */
export function flawOf(task: Task, points: readonly XY[], steps: readonly Step[]): Flaw | null {
  const start = startOf(task, points);
  if (!fits(start, steps)) return null;
  const answer = madeFor(start, steps);
  const found = repairs(start, steps, [answer], GOALS[task], 1);
  const eyed = steps.flatMap((s, i) => ("at" in s ? [i] : []));
  if (eyed.length > 0)
    return eyed.length === 1 && found.every((r) => r.at === eyed[0])
      ? { step: eyed[0], slip: "by-eye", instead: null }
      : null;
  const [one] = found;
  const single = found.length > 0 && found.every((r) => r.at === one.at && r.slip === one.slip);
  return single ? { step: one.at, slip: one.slip, instead: one.step } : null;
}

/** Whether a classmate's figure can be read: every point is on the board, with room around it. */
function readable(task: Task, points: readonly XY[], steps: readonly Step[]): boolean {
  const made = draw(startOf(task, points), steps);
  const places = made.flatMap((t) => (t?.kind === "point" ? [t.at] : []));
  return (
    made.every((t) => t !== null) &&
    places.every((p, i) => onBoard(p) && places.slice(i + 1).every((q) => gap(p, q) >= 0.7))
  );
}

/**
 * One classmate's version with this kind of mistake, or null if this start has none that's fair. The place of the bad
 * step is chosen before the version is, so versions that put it in the same place don't make that place likelier.
 */
export function pickVersion(rand: () => number, task: Task, points: readonly XY[], slip: Slip): Step[] | null {
  const byPlace = new Map<number, Step[][]>();
  for (const steps of versions(task, points)) {
    const flaw = readable(task, points, steps) ? flawOf(task, points, steps) : null;
    if (flaw?.slip === slip) byPlace.set(flaw.step, [...(byPlace.get(flaw.step) ?? []), steps]);
  }
  return byPlace.size > 0 ? pick(rand, pick(rand, [...byPlace.values()])) : null;
}
/** Whether this is one of the versions made here. */
export function isVersion(task: Task, points: readonly XY[], steps: readonly Step[]): boolean {
  const text = JSON.stringify(steps);
  return versions(task, points).some((v) => JSON.stringify(v) === text) && readable(task, points, steps);
}
