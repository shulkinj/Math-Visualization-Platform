import { draw, gap, gap2, sameLength, samePlace, type Goal, type Step, type XY } from "../../core/constructions";
import {
  between,
  byEye,
  circle,
  clearOf,
  crossing,
  halve,
  inBox,
  lineOn,
  onBoard,
  ray,
  segment,
  wholeLine,
  type LevelRules,
  type Pair,
} from "./rules";
import { halvesAngle, middle, placeOf } from "./tasks";

/*
 * Level 2, Cut in half: two places that match, and the line between them. A classmate's versions have a segment CD to
 * set the compass by, so that they can say which width they're keeping.
 */

export type HalvesTask = "middle" | "quarter" | "half-angle" | "fair" | "middle-by" | "fair-by";

const STARTS: LevelRules<HalvesTask>["starts"] = {
  middle: { count: 2, shapes: [segment(0, 1)] },
  quarter: { count: 2, shapes: [segment(0, 1)] },
  "half-angle": { count: 3, shapes: [ray(0, 1), ray(0, 2)] },
  fair: { count: 4, shapes: [segment(0, 1), wholeLine(2, 3)] },
  "middle-by": { count: 4, shapes: [segment(0, 1), segment(2, 3)] },
  "fair-by": { count: 6, shapes: [segment(0, 1), segment(2, 3), wholeLine(4, 5)] },
};

/** A quarter of the way from A to B. */
const quarter: Goal = (figure, answer, size) => {
  const [a, b, q] = [0, 1, answer[0]].map((id) => placeOf(figure, id));
  if (answer.length !== 1 || !a || !b || !q) return false;
  return samePlace(q, [(3 * a[0] + b[0]) / 4, (3 * a[1] + b[1]) / 4], size);
};
/** As far from one given point as from another. */
const evenFrom =
  (i: number, j: number): Goal =>
  (figure, answer, size) => {
    const [a, b, p] = [i, j, answer[0]].map((id) => placeOf(figure, id));
    return answer.length === 1 && !!a && !!b && !!p && sameLength(gap(p, a), gap(p, b), size);
  };
/** As far from A as from B, and on the line through two other points. */
const evenOnLine =
  (c: number, d: number): Goal =>
  (figure, answer, size) => {
    const [p, q, r] = [c, d, answer[0]].map((id) => placeOf(figure, id));
    if (!p || !q || !r || !evenFrom(0, 1)(figure, answer, size)) return false;
    const off = (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
    return sameLength(off / gap(p, q), 0, size);
  };

/* ---- starts ---- */

function tryPoints(rand: () => number, task: HalvesTask): XY[] {
  const at = inBox(rand);
  const all: Pair = [-4.4, 4.4];
  const mid: Pair = [-3, 3];
  switch (task) {
    case "middle":
    case "quarter":
      return [at(mid, mid), at(mid, mid)];
    case "half-angle":
      return [at([-4, -1], [-4, 0]), at([-2, 3.5], all), at([-4.4, 3], all)];
    case "fair":
      return [at(mid, mid), at(mid, mid), at(all, all), at(all, all)];
    case "middle-by":
      return [at([-4, 1], mid), at([-4, 1], mid), at([1.5, 4.4], all), at([1.5, 4.4], all)];
    case "fair-by":
      return [at(mid, mid), at(mid, mid), at(all, all), at(all, all), at(all, all), at(all, all)];
  }
}

/** Two circles as wide as this, around A and B, and both places they cross. */
const crossed = (points: readonly XY[], shapes: number, width: Pair): (XY | null)[] => {
  const first = points.length + shapes;
  const made = draw({ points, shapes: Array.from({ length: shapes }, () => segment(0, 1)) }, [
    circle(0, width),
    circle(1, width),
    crossing(first, first + 1, 0),
    crossing(first, first + 1, 1),
  ]);
  return [first + 2, first + 3].map((id) => placeOf(made, id));
};
/** Where the line through two points is as far from A as from B, unless it nearly misses. */
function evenPlace([a, b]: readonly XY[], [c, d]: readonly XY[]): XY | null {
  const [ab, cd] = [
    [b[0] - a[0], b[1] - a[1]],
    [d[0] - c[0], d[1] - c[1]],
  ];
  const across = ab[0] * cd[0] + ab[1] * cd[1];
  if (Math.abs(across) < 0.4 * gap(a, b) * gap(c, d)) return null;
  const share = (((a[0] + b[0]) / 2 - c[0]) * ab[0] + ((a[1] + b[1]) / 2 - c[1]) * ab[1]) / across;
  return [c[0] + share * cd[0], c[1] + share * cd[1]];
}

function fits(task: HalvesTask, points: readonly XY[]): boolean {
  const [a, b, c, d, e, f] = points;
  const long = gap(a, b);
  const half: XY = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  /** Both crossings can be reached, and a line through them has room. */
  const reached = (width: Pair, shapes: number) =>
    crossed(points, shapes, width).every((x) => x !== null && onBoard(x) && clearOf(points, x, 0.7));
  /** The compass is plainly wide enough, and plainly not as wide as AB. */
  const wideEnough = (wide: number) => wide >= 0.64 * long && Math.abs(wide - long) >= 0.4 && wide <= 4.2;
  switch (task) {
    case "middle":
      return between(long, 2.4, 4.8) && reached([0, 1], 1);
    case "quarter":
      return between(long, 3.4, 4.8) && reached([0, 1], 1);
    case "half-angle": {
      const other = gap(a, c);
      if (!between(long, 1.9, 3.4) || Math.abs(long - other) < 0.8) return false;
      const turn = ((b[0] - a[0]) * (c[0] - a[0]) + (b[1] - a[1]) * (c[1] - a[1])) / (long * other);
      // Plainly an angle, neither nearly flat nor nearly shut.
      if (!between(turn, -0.35, 0.85)) return false;
      return onBoard([b[0] + (long / other) * (c[0] - a[0]), b[1] + (long / other) * (c[1] - a[1])]);
    }
    case "fair": {
      const end = evenPlace([a, b], [c, d]);
      if (!end || !between(long, 2.4, 4.6) || !reached([0, 1], 2)) return false;
      const others = crossed(points, 2, [0, 1]).map((x) => x!);
      return onBoard(end) && clearOf([...points, half, ...others], end, 0.95);
    }
    case "middle-by": {
      const others = crossed(points, 2, [2, 3]);
      return (
        between(long, 2.4, 4.8) &&
        wideEnough(gap(c, d)) &&
        reached([2, 3], 2) &&
        others.every((x) => clearOf([half], x!, 0.8)) &&
        clearOf([c, d], half, 1)
      );
    }
    case "fair-by": {
      const end = evenPlace([a, b], [e, f]);
      if (!end || !between(long, 2.4, 4.6) || !wideEnough(gap(c, d)) || !reached([2, 3], 3)) return false;
      const others = crossed(points, 3, [2, 3]);
      return onBoard(end) && clearOf([...points, half, ...others.map((x) => x!)], end, 0.7);
    }
  }
}

/* ---- a classmate's construction ---- */

function versions(task: HalvesTask, points: readonly XY[]): Step[][] {
  const { count, shapes } = STARTS[task];
  const first = count + shapes.length;
  const [a, b, , , e, f] = points;
  if (task === "half-angle") return angleVersions(points);
  if (task !== "middle-by" && task !== "fair-by") return [];
  const [ab, on] = [count, task === "middle-by" ? count : count + 2];
  const [kept, other]: Pair[] = [
    [2, 3],
    [0, 1],
  ];
  const end: XY = task === "middle-by" ? [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] : evenPlace([a, b], [e, f])!;
  const corners = crossed(points, shapes.length, kept);
  const [one, two, line] = [first, first + 1, first + 4];
  /** Both crossings of the first two circles, and the line through them. */
  const joined = [crossing(one, two, 0), crossing(one, two, 1), lineOn(first + 2, first + 3)];
  // Either circle can come first.
  return (
    [
      [0, 1],
      [1, 0],
    ] as const
  ).flatMap(([p, q]) => {
    const [right, next] = [circle(p, kept), circle(q, kept)];
    const whole = (x: Step, y: Step) => [x, y, ...joined, crossing(on, line, 0)];
    const ending = (last: Step) => [right, next, ...joined, last];
    return [
      whole(circle(p, other), next),
      whole(right, circle(q, other)),
      // The needle stayed at an end of CD.
      ...[2, 3].flatMap((left) => [whole(circle(left, kept), next), whole(right, circle(left, kept))]),
      ...([0, 1] as const).flatMap((which) => [
        // The place where a circle crosses, instead of the line.
        ending(crossing(on, one, which)),
        // Found before the second circle, by looking.
        [
          right,
          byEye(one, corners[which]!),
          next,
          { make: "cross", of: [one, first + 2], which: (p === 0 ? 1 - which : which) as 0 | 1 } as const,
          lineOn(first + 1, first + 3),
          crossing(on, line, 0),
        ],
      ]),
      ...(on === ab ? [] : [ending(crossing(ab, line, 0))]),
      [right, next, crossing(one, two, 0), byEye(on, end)],
    ];
  });
}

/** Points on both sides of the angle, a circle around each, and where those cross. */
function angleVersions(points: readonly XY[]): Step[][] {
  const [a, b, c] = points;
  const [kept, other]: Pair[] = [
    [0, 1],
    [0, 2],
  ];
  const first = 5;
  const share = Math.sqrt(gap2(a, b) / gap2(a, c));
  const onSide: XY = [a[0] + share * (c[0] - a[0]), a[1] + share * (c[1] - a[1])];
  const end: XY = [onSide[0] + b[0] - a[0], onSide[1] + b[1] - a[1]];
  const begin = [circle(0, kept), crossing(4, first, 1)];
  const side = first + 1;
  const away = { not: 0 };
  const both = (x: Step, y: Step, last = crossing(first + 2, first + 3, away)) => [...begin, x, y, last];
  const [atB, atSide] = [circle(1, kept), circle(side, kept)];
  const all = [
    both(atB, circle(2, kept)),
    both(circle(2, kept), atB),
    [circle(1, kept), crossing(4, first, 1), atB, atSide, crossing(first + 2, first + 3, away)],
    both(atB, circle(side, other)),
    both(circle(1, other), atSide),
    both(atSide, circle(1, other)),
    both(circle(side, other), atB),
    ...([0, 1] as const).flatMap((which) => [
      both(atB, atSide, crossing(first, first + 2, which)),
      both(atB, atSide, crossing(first, first + 3, which)),
    ]),
    [byEye(4, onSide), atB, circle(first, kept), crossing(first + 1, first + 2, away)],
    [...begin, atB, byEye(first + 2, end)],
    [...begin, atSide, byEye(first + 2, end)],
  ];
  // Some classmates draw the line too, so the number of steps doesn't hint at the mistake.
  return all.flatMap((steps) => [steps, [...steps, lineOn(0, first + steps.length - 1)]]);
}

export const HALVES: LevelRules<HalvesTask> = {
  built: ["middle", "quarter", "half-angle", "fair"],
  reviewed: ["middle-by", "fair-by", "half-angle"],
  starts: STARTS,
  goals: {
    middle,
    quarter,
    "half-angle": halvesAngle,
    fair: evenOnLine(2, 3),
    "middle-by": middle,
    "fair-by": evenOnLine(4, 5),
  },
  almost: {
    middle: { goal: evenFrom(0, 1), mistake: "even-but-elsewhere" },
    fair: { goal: evenFrom(0, 1), mistake: "even-but-elsewhere" },
    "half-angle": { goal: evenFrom(1, 2), mistake: "uneven-sides" },
  },
  plan: { "middle-by": [2, 3], "fair-by": [2, 3], "half-angle": [0, 1] },
  usual: {
    middle: [[...halve(0, 1, 3), crossing(2, 7, 0)]],
    quarter: [[...halve(0, 1, 3), crossing(2, 7, 0), ...halve(0, 8, 9), crossing(2, 13, 0)]],
    "half-angle": [
      [circle(0, [0, 1]), crossing(4, 5, 1), circle(1, [0, 1]), circle(6, [0, 1]), crossing(7, 8, { not: 0 })],
    ],
    fair: [[...halve(0, 1, 6), crossing(5, 10, 0)]],
  },
  tryPoints,
  fits,
  versions,
};
