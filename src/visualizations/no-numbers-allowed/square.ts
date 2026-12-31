import {
  crossings,
  draw,
  gap,
  gap2,
  sameLength,
  samePlace,
  type Goal,
  type Step,
  type XY,
} from "../../core/constructions";
import {
  between,
  byEye,
  circle,
  clearOf,
  crossing,
  inBox,
  lineOn,
  numbered,
  onBoard,
  ray,
  segment,
  towards,
  wholeLine,
  type LevelRules,
  type Named,
  type Pair,
} from "./rules";
import { evenFrom, placeOf } from "./tasks";

/*
 * Level 3, Square and parallel: right angles, matching angles and parallel lines, all made from matching lengths. Where
 * the direction of a line is what matters, any point on it will do.
 */

export type SquareTask = "upright" | "drop" | "copy-angle" | "parallel" | "upright-by" | "parallel-by";

const STARTS: LevelRules<SquareTask>["starts"] = {
  upright: { count: 2, shapes: [wholeLine(0, 1)] },
  drop: { count: 3, shapes: [wholeLine(0, 1)] },
  "copy-angle": { count: 5, shapes: [ray(0, 1), ray(0, 2), ray(3, 4)] },
  parallel: { count: 3, shapes: [wholeLine(0, 1)], side: [0, 1, 2] },
  "upright-by": { count: 4, shapes: [wholeLine(0, 1), segment(2, 3)] },
  "parallel-by": { count: 3, shapes: [wholeLine(0, 1), segment(0, 2)], side: [0, 1, 2] },
};

/* ---- goals ---- */

const way = (a: XY, b: XY): XY => [b[0] - a[0], b[1] - a[1]];
const dot = (u: XY, v: XY) => u[0] * v[0] + u[1] * v[1];
const turn = (u: XY, v: XY) => u[0] * v[1] - u[1] * v[0];

/** How far the point is along line AB from a given point, and how far off to the side. Null at that point itself. */
function fromLine(from: number, ...[figure, answer, size]: Parameters<Goal>): { along: number; off: number } | null {
  const [a, b, c, p] = [0, 1, from, answer[0]].map((id) => placeOf(figure, id));
  if (answer.length !== 1 || !a || !b || !c || !p || samePlace(c, p, size)) return null;
  const long = gap(a, b);
  return { along: dot(way(c, p), way(a, b)) / long, off: turn(way(a, b), way(c, p)) / long };
}
/** The line from the given point to this one is at a right angle to line AB. */
const squareFrom =
  (from: number): Goal =>
  (figure, answer, size) => {
    const at = fromLine(from, figure, answer, size);
    return at !== null && sameLength(at.along, 0, size);
  };
/** The point on line AB where a line from C meets it at a right angle. */
const foot: Goal = (figure, answer, size) => {
  const at = fromLine(0, figure, answer, size);
  return at !== null && sameLength(at.off, 0, size) && squareFrom(2)(figure, answer, size);
};
const parallel: Goal = (figure, answer, size) => {
  const at = fromLine(2, figure, answer, size);
  return at !== null && sameLength(at.off, 0, size);
};
/** The angle at D, from E to this point, is as big as the one at A from B to C. It can open either way. */
const sameAngle: Goal = (figure, answer, size) => {
  const [a, b, c, d, e, p] = [0, 1, 2, 3, 4, answer[0]].map((id) => placeOf(figure, id));
  if (answer.length !== 1 || !a || !b || !c || !d || !e || !p || samePlace(d, p, size)) return false;
  const open = (corner: XY, one: XY, two: XY) => {
    const [u, v] = [way(corner, one), way(corner, two)];
    const both = Math.sqrt(dot(u, u) * dot(v, v));
    return [dot(u, v) / both, Math.abs(turn(u, v)) / both];
  };
  const [was, is] = [open(a, b, c), open(d, e, p)];
  return was.every((n, i) => sameLength(n, is[i], 1));
};
const farCorner = ([a, b, c]: readonly XY[]): XY => [b[0] + c[0] - a[0], b[1] + c[1] - a[1]];
/** As far from C as B is from A, and as far from B as C is from A, on the side that makes a parallel line. */
const fourthCorner: Goal = (figure, answer, size) => {
  const [a, b, c, p] = [0, 1, 2, answer[0]].map((id) => placeOf(figure, id));
  return answer.length === 1 && !!a && !!b && !!c && !!p && samePlace(p, farCorner([a, b, c]), size);
};

/* ---- starts ---- */

function tryPoints(rand: () => number, task: SquareTask): XY[] {
  const at = inBox(rand);
  const all: Pair = [-4.4, 4.4];
  switch (task) {
    case "upright":
      return [at([-2, 2], [-2, 2]), at([-3.5, 3.5], [-3.5, 3.5])];
    case "drop":
    case "parallel":
    case "parallel-by":
      return [at([-4, 0], [-4, 0]), at([-1, 4], [-4, 1]), at(all, [-1, 4.4])];
    case "copy-angle":
      return [
        at([-4.4, -2], [0.4, 2.5]),
        at([-3, 0.5], all),
        at(all, [0, 4.4]),
        at([-3, 3], [-3, -0.5]),
        at(all, [-4.4, 0]),
      ];
    case "upright-by":
      return [at([-2, 1], [-2, 2]), at([-3.5, 3.5], [-3.5, 3.5]), at([1.5, 4.4], all), at([1.5, 4.4], all)];
  }
}

/** How far a point is from the line through two others. */
const offLine = ([a, b, c]: readonly XY[]) => Math.abs(turn(way(a, b), way(a, c))) / gap(a, b);
const mirrored = ([a, b, c]: readonly XY[]): XY => {
  const f = footOf([a, b, c]);
  return [2 * f[0] - c[0], 2 * f[1] - c[1]];
};
const footOf = ([a, b, c]: readonly XY[]): XY => {
  const share = dot(way(a, b), way(a, c)) / gap2(a, b);
  return [a[0] + share * (b[0] - a[0]), a[1] + share * (b[1] - a[1])];
};

function fits(task: SquareTask, points: readonly XY[]): boolean {
  const [a, b, c, d, e] = points;
  const long = gap(a, b);
  /** The matching point on the line, on the other side of A, and the two places as far from it as from B. */
  const uprights = (wide: number): XY[] => {
    const up = Math.sqrt(Math.max(0, wide * wide - long * long)) / long;
    return [1, -1].map((side) => [a[0] - side * up * (b[1] - a[1]), a[1] + side * up * (b[0] - a[0])]);
  };
  const other = (): XY => [2 * a[0] - b[0], 2 * a[1] - b[1]];
  switch (task) {
    case "upright":
      return between(long, 1.3, 2.3) && [other(), ...uprights(2 * long)].every(onBoard);
    case "upright-by": {
      const wide = gap(c, d);
      if (!between(long, 1.3, 2.3) || !between(wide, long + 0.5, 4.2) || Math.abs(wide - 2 * long) < 0.4) return false;
      // Neither end of CD is nearly straight up or down from A, which would show where the right angle goes.
      if ([c, d].some((p) => Math.abs(dot(way(a, b), way(a, p))) < 0.6 * long)) return false;
      const found = [other(), ...uprights(wide)];
      return found.every((x) => onBoard(x) && clearOf(points, x)) && gap(found[1], a) >= 1;
    }
    case "drop": {
      const [end, back] = [footOf(points), mirrored(points)];
      return (
        between(long, 2, 5) &&
        between(gap(c, end), 1.2, 3.4) &&
        [end, back].every(onBoard) &&
        // Off to one side as often as not, but never straight over a point that's there.
        clearOf([a, b], end, 1.2) &&
        clearOf([[(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]], end, 0.8)
      );
    }
    case "parallel":
    case "parallel-by": {
      const [side, end] = [gap(a, c), farCorner(points)];
      if (!between(long, 1.8, 4) || !between(side, 1.8, 4) || Math.abs(long - side) < 0.5) return false;
      // The other place the circles cross is this corner flipped over the line through B and C.
      const wrong = mirrored([b, c, end]);
      return (
        offLine(points) >= 1.4 && onBoard(end) && clearOf([...points, wrong], end, 1) && clearOf(points, wrong, 0.8)
      );
    }
    case "copy-angle": {
      const side = gap(a, c);
      if (!between(long, 1.5, 2.6) || Math.abs(side - long) < 1.2 || Math.abs(gap(d, e) - long) < 1.2) return false;
      const open = dot(way(a, b), way(a, c)) / (long * side);
      if (!between(open, -0.35, 0.85)) return false;
      const [onSide, start] = [towards(a, c, long), towards(d, e, long)];
      // Not so near an equal-sided triangle that the wrong width looks right.
      const across = gap(b, onSide);
      if (across < 0.9 || Math.abs(across - long) < 0.4) return false;
      const [cos, sin] = [open, Math.sqrt(1 - open * open)];
      const [x, y] = way(d, start);
      const ends = [sin, -sin].map((s): XY => [d[0] + cos * x - s * y, d[1] + s * x + cos * y]);
      return (
        [onSide, start].every((p) => onBoard(p) && clearOf(points, p, 1.2)) &&
        ends.some((p) => onBoard(p)) &&
        // The two angles are apart, so their letters can't be mixed up.
        [start, ...ends].every((p) => clearOf([a, b, c, onSide], p, 0.9))
      );
    }
  }
}

/* ---- a classmate's construction ---- */

/** The right steps, with some of them changed. */
const changed = (steps: readonly Named[], ...to: readonly Named[]): Named[] =>
  steps.map((s) => to.find(([name]) => name === s[0]) ?? s);
const without = (steps: readonly Named[], ...names: string[]) => steps.filter(([name]) => !names.includes(name));
const both = [0, 1] as const;

function versions(task: SquareTask, points: readonly XY[]): Step[][] {
  const { count, shapes } = STARTS[task];
  const [first, corner] = [count + shapes.length, task === "upright-by" ? 0 : task === "copy-angle" ? 3 : 2];
  const all =
    task === "upright-by"
      ? uprightVersions(points)
      : task === "parallel-by"
        ? parallelVersions(points)
        : task === "copy-angle"
          ? angleVersions(points)
          : [];
  // Some classmates draw the line too, so the number of steps doesn't hint at the mistake.
  return all.flatMap((steps) => {
    const plain = numbered(first, steps);
    const drawn = [...plain, lineOn(corner, first + plain.length - 1)];
    // Two steps are too few to choose from.
    return plain.length > 2 ? [plain, drawn] : [drawn];
  });
}

/** A point as far from A as B is, on the other side, and matching circles around both. */
function uprightVersions(points: readonly XY[]): Named[][] {
  const [a, b, c, d] = points;
  const [ab, cd]: Pair[] = [
    [0, 1],
    [2, 3],
  ];
  const opposite: XY = [2 * a[0] - b[0], 2 * a[1] - b[1]];
  const [round, mark]: Named[] = [
    ["round", () => circle(0, ab)],
    ["mark", (id) => crossing(4, id.round, 0)],
  ];
  const [atB, atMark]: Named[] = [
    ["atB", () => circle(1, cd)],
    ["atMark", (id) => circle(id.mark, cd)],
  ];
  const up = Math.sqrt(gap2(c, d) - gap2(a, b)) / gap(a, b);
  return both.flatMap((which) => {
    const end: Named = ["end", (id) => crossing(id.atB, id.atMark, which)];
    const side = which ? 1 : -1;
    const top: XY = [a[0] - side * up * (b[1] - a[1]), a[1] + side * up * (b[0] - a[0])];
    const orders: Named[][] = [
      [round, mark, atB, atMark, end],
      [round, mark, atMark, atB, end],
      [atB, round, mark, atMark, end],
    ];
    return orders.flatMap((steps, n): Named[][] => [
      changed(steps, ["round", () => circle(0, cd)]),
      ...[2, 3].map((left) => changed(steps, ["round", () => circle(left, ab)])),
      changed(steps, ["atB", () => circle(1, ab)]),
      changed(steps, ["atMark", (id) => circle(id.mark, ab)]),
      changed(steps, ["atMark", (id) => circle(id.mark, [id.mark, 1])]),
      // Around A too early, there would be two circles around A before anyone could say which is meant.
      ...(n === 2 ? [2, 3] : [0, 2, 3]).flatMap((left) => [
        changed(steps, ["atB", () => circle(left, cd)]),
        changed(steps, ["atMark", () => circle(left, cd)]),
      ]),
      ...both.flatMap((w) => [
        changed(steps, ["end", (id) => crossing(id.round, id.atB, w)]),
        changed(steps, ["end", (id) => crossing(id.round, id.atMark, w)]),
      ]),
      without(changed(steps, ["mark", () => byEye(4, opposite)]), "round"),
      // Whichever wide circle would have come second is never drawn.
      n === 1
        ? without(changed(steps, ["end", (id) => byEye(id.atMark, top)]), "atB")
        : without(changed(steps, ["end", (id) => byEye(id.atB, top)]), "atMark"),
    ]);
  });
}

/** The fourth corner of a four-sided shape whose opposite sides match. */
function parallelVersions(points: readonly XY[]): Named[][] {
  const [ab, ac, bc]: Pair[] = [
    [0, 1],
    [0, 2],
    [1, 2],
  ];
  const [atC, atB]: Named[] = [
    ["atC", () => circle(2, ab)],
    ["atB", () => circle(1, ac)],
  ];
  const end = (which: 0 | 1): Named => ["end", (id) => crossing(id.atC, id.atB, which)];
  const corner = farCorner(points);
  return [
    [atC, atB],
    [atB, atC],
  ].flatMap((circles) => [
    ...both.flatMap((which) => {
      const steps = [...circles, end(which)];
      return [
        // Right for one of the two, and at the other crossing for the other.
        steps,
        ...[ac, bc].map((width) => changed(steps, ["atC", () => circle(2, width)])),
        ...[ab, bc].map((width) => changed(steps, ["atB", () => circle(1, width)])),
        changed(steps, ["atC", () => circle(0, ab)]),
        changed(steps, ["atB", () => circle(0, ac)]),
        changed(steps, ["end", (id) => crossing(3, id.atC, which)]),
        changed(steps, ["end", (id) => crossing(3, id.atB, which)]),
      ];
    }),
    ...circles.map((only): Named[] => [only, ["end", (id) => byEye(id[only[0]], corner)]]),
  ]);
}

/** Matching circles around A and D, and then the distance across the angle. */
function angleVersions(points: readonly XY[]): Named[][] {
  const [a, b, c, d, e] = points;
  const [ab, ac, de]: Pair[] = [
    [0, 1],
    [0, 2],
    [3, 4],
  ];
  const long = gap(a, b);
  const steps: Named[] = [
    ["atA", () => circle(0, ab)],
    ["side", (id) => crossing(6, id.atA, 1)],
    ["atD", () => circle(3, ab)],
    ["base", (id) => crossing(7, id.atD, 1)],
  ];
  const orders: Named[][] = [steps, [steps[2], steps[3], steps[0], steps[1]], [steps[0], steps[2], steps[1], steps[3]]];
  const across: Named = ["across", (id) => circle(id.base, [1, id.side])];
  const made = draw({ points, shapes: STARTS["copy-angle"].shapes }, numbered(8, [...steps, across]));
  const ends = crossings(made[10], made[12]);
  return orders.flatMap((begin) =>
    both.flatMap((which) => {
      const whole: Named[] = [...begin, across, ["end", (id) => crossing(id.atD, id.across, which)]];
      const end = ends[which];
      const guessed: Named = ["base", () => byEye(7, towards(d, e, long))];
      return [
        ...[ac, de].map((width) => changed(whole, ["atA", () => circle(0, width)])),
        ...[ac, de].map((width) => changed(whole, ["atD", () => circle(3, width)])),
        ...[ab, [1, 2] as const].map((width) => changed(whole, ["across", (id) => circle(id.base, width)])),
        changed(whole, ["atA", () => circle(1, ab)]),
        changed(whole, ["atD", () => circle(4, ab)]),
        changed(whole, ["across", (id) => circle(4, [1, id.side])]),
        changed(whole, ["end", (id) => crossing(7, id.across, which)]),
        without(changed(whole, ["side", () => byEye(6, towards(a, c, long))]), "atA"),
        // Before the circle that would have shown where it goes.
        [...steps.slice(0, 2), guessed, ...steps.slice(2, 3), ...whole.slice(4)],
        ...(end ? [without(changed(whole, ["end", (id) => byEye(id.atD, end)]), "across")] : []),
      ];
    }),
  );
}

export const SQUARE: LevelRules<SquareTask> = {
  built: ["upright", "drop", "copy-angle", "parallel"],
  reviewed: ["upright-by", "copy-angle", "parallel-by"],
  starts: STARTS,
  goals: {
    upright: squareFrom(0),
    drop: foot,
    "copy-angle": sameAngle,
    parallel,
    "upright-by": squareFrom(0),
    "parallel-by": fourthCorner,
  },
  almost: {
    upright: { goal: evenFrom(0, 1), mistake: "even-not-upright" },
    drop: { goal: squareFrom(2), mistake: "across-not-on-line" },
  },
  plan: {
    "upright-by": [
      [0, 1],
      [2, 3],
    ],
  },
  usual: {
    upright: [
      [circle(0, [0, 1]), crossing(2, 3, 0), circle(1, [1, 4]), circle(4, [1, 4]), crossing(5, 6, 0)],
      [circle(0, [0, 1]), crossing(2, 3, 0), circle(1, [1, 4]), circle(4, [1, 4]), crossing(5, 6, 1)],
    ],
    drop: [[circle(0, [0, 2]), circle(1, [1, 2]), crossing(4, 5, { not: 2 }), lineOn(2, 6), crossing(3, 7, 0)]],
    "copy-angle": both.map((which) => [
      circle(0, [0, 1]),
      crossing(6, 8, 1),
      circle(3, [0, 1]),
      crossing(7, 10, 1),
      circle(11, [1, 9]),
      crossing(10, 12, which),
    ]),
    // A is on the other side of the line through B and C from the one that's wanted.
    parallel: [[circle(2, [0, 1]), circle(1, [0, 2]), crossing(4, 5, { not: 0 })]],
  },
  tryPoints,
  fits,
  versions,
};
