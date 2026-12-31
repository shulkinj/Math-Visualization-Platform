import { draw, gap, sameLength, samePlace, type Goal, type Step, type XY } from "../../core/constructions";
import {
  between,
  byEye,
  circle,
  clearOf,
  crossing,
  inBox,
  lineOn,
  onBoard,
  ray,
  segment,
  towards,
  wholeLine,
  type LevelRules,
  type Pair,
} from "./rules";
import { equalSides, placeOf } from "./tasks";

/*
 * Level 1, Same length: everything here is a length carried from one place to another.
 */

export type SameTask = "equal" | "copy" | "join" | "double" | "triple" | "triangle";

const STARTS: LevelRules<SameTask>["starts"] = {
  equal: { count: 2, shapes: [segment(0, 1)] },
  copy: { count: 4, shapes: [segment(0, 1), wholeLine(2, 3)] },
  join: { count: 6, shapes: [segment(0, 1), segment(2, 3), wholeLine(4, 5)] },
  double: { count: 2, shapes: [ray(0, 1)] },
  triple: { count: 2, shapes: [ray(0, 1)] },
  triangle: { count: 6, shapes: [segment(0, 1), segment(2, 3), segment(4, 5)] },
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
const GOALS: Record<SameTask, Goal> = {
  equal: equalSides,
  copy: only(([a, b, c, d]) => towards(c, d, gap(a, b))),
  join: only(([a, b, c, d, e, f]) => towards(e, f, gap(a, b) + gap(c, d))),
  double: only(([a, b]) => towards(a, b, 2 * gap(a, b))),
  triple: only(([a, b]) => towards(a, b, 3 * gap(a, b))),
  triangle: cornerAt([2, 3], [4, 5]),
};

/** Both circles of the triangle, and both places they cross, at numbers 11 and 12. */
const BOTH_CORNERS: readonly Step[] = [circle(0, [2, 3]), circle(1, [4, 5]), crossing(9, 10, 0), crossing(9, 10, 1)];

function tryPoints(rand: () => number, task: SameTask): XY[] {
  const at = inBox(rand);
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

function fits(task: SameTask, points: readonly XY[]): boolean {
  const [a, b, c, d, e, f] = points;
  const long = gap(a, b);
  const differ = (...all: number[]) => all.every((x, i) => all.slice(i + 1).every((y) => Math.abs(x - y) >= 0.4));
  const clear = (at: XY) => clearOf(points, at);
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
      const made = draw({ points, shapes: STARTS.triangle.shapes }, BOTH_CORNERS);
      const corners = [11, 12].map((id) => placeOf(made, id)!);
      return corners.some(onBoard) && corners.every(clear);
    }
  }
}

function versions(task: SameTask, points: readonly XY[]): Step[][] {
  const first = STARTS[task].count + STARTS[task].shapes.length;
  const [a, b, c, d, e, f] = points;
  if (task === "triangle") {
    const [sideA, sideB] = [
      [2, 3],
      [4, 5],
    ] as const;
    const ends = (corner: number): Step[] => [lineOn(0, corner), lineOn(1, corner)];
    const made = draw({ points, shapes: STARTS.triangle.shapes }, BOTH_CORNERS);
    return ([0, 1] as const).flatMap((which) => {
      const both = (one: Step, two: Step) => [one, two, crossing(first, first + 1, which), ...ends(first + 2)];
      const corner = placeOf(made, first + 2 + which)!;
      const [rightA, rightB] = [circle(0, sideA), circle(1, sideB)];
      return [
        [rightA, byEye(first, corner), ...ends(first + 1)],
        [rightB, byEye(first, corner), ...ends(first + 1)],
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
  const along = (line: number, from: number, one: Pair, two: Pair) => ({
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
      [byEye(8, towards(e, f, one.far)), circle(first, two.width), crossing(8, first + 1, 1)],
      [rightOne, crossing(8, first, 1), byEye(8, towards(e, f, one.far + two.far))],
    ];
  });
}

/** One length and then the other, from E toward F. */
const laid = (one: Pair, two: Pair) => [circle(4, one), crossing(8, 9, 1), circle(10, two), crossing(8, 11, 1)];

export const SAME: LevelRules<SameTask> = {
  built: ["equal", "copy", "join", "double", "triple", "triangle"],
  // The others are too short, or have mistakes that could be put right in more than one way.
  reviewed: ["join", "triangle"],
  starts: STARTS,
  goals: GOALS,
  almost: { triangle: { goal: cornerAt([4, 5], [2, 3]), mistake: "swapped-lengths" } },
  usual: {
    copy: [[circle(2, [0, 1]), crossing(5, 6, 1)]],
    join: [laid([0, 1], [2, 3]), laid([2, 3], [0, 1])],
    triangle: [BOTH_CORNERS],
  },
  tryPoints,
  fits,
  versions,
};
