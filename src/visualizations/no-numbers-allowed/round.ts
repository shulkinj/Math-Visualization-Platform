import { gap2, samePlace, type Goal, type Step, type XY } from "../../core/constructions";
import {
  between,
  byEye,
  circle,
  crossing,
  inBox,
  lineOn,
  numbered,
  onBoard,
  wholeLine,
  type LevelRules,
  type Named,
} from "./rules";
import { placeOf } from "./tasks";

/*
 * Level 4, Inside a circle: shapes with equal sides and equal angles, with every corner on a circle around A. B is one
 * corner, and the rest have to be found.
 */

export type RoundTask = "hexagon" | "third" | "square" | "eighth" | "square-by";

const ROUND_A = { make: "circle", center: 0, width: [0, 1] } as const;
const STARTS: LevelRules<RoundTask>["starts"] = {
  hexagon: { count: 2, shapes: [ROUND_A] },
  third: { count: 2, shapes: [ROUND_A] },
  square: { count: 2, shapes: [ROUND_A] },
  eighth: { count: 2, shapes: [ROUND_A] },
  "square-by": { count: 2, shapes: [ROUND_A, wholeLine(0, 1)] },
};

/* ---- goals ---- */

const [HALF, ROOT_2, ROOT_3] = [0.5, Math.sqrt(2) / 2, Math.sqrt(3) / 2];
/** How far along AB, and how far to the left of it, each way of turning B around A goes. */
type Turn = readonly [along: number, left: number];
const HEXAGON: Turn[] = [
  [HALF, ROOT_3],
  [-HALF, ROOT_3],
  [-1, 0],
  [-HALF, -ROOT_3],
  [HALF, -ROOT_3],
];
const TRIANGLE: Turn[] = [HEXAGON[1], HEXAGON[3]];
const SQUARE_AT: Turn[] = [
  [0, 1],
  [-1, 0],
  [0, -1],
];
const turned = ([a, b]: readonly XY[], [along, left]: Turn): XY => {
  const [x, y] = [b[0] - a[0], b[1] - a[1]];
  return [a[0] + along * x - left * y, a[1] + along * y + left * x];
};
/** The points are at all of these, in any order, and nowhere else. */
const allAt =
  (turns: readonly Turn[]): Goal =>
  (figure, answer, size) => {
    const [a, b, ...at] = [0, 1, ...answer].map((id) => placeOf(figure, id));
    if (!a || !b || at.length !== turns.length) return false;
    return turns.every((t) => at.some((p) => p && samePlace(p, turned([a, b], t), size)));
  };
const anyOf =
  (...goals: Goal[]): Goal =>
  (...given) =>
    goals.some((goal) => goal(...given));

/* ---- starts ---- */

/** Wide enough to tap around, and narrow enough to fit circles twice as wide. */
function fits(task: RoundTask, points: readonly XY[]): boolean {
  const [a, b] = points;
  if (!between(Math.sqrt(gap2(a, b)), 2, 2.6)) return false;
  const all = [...HEXAGON, ...SQUARE_AT].map((t) => turned(points, t));
  // Where two circles as wide as BC cross.
  const far = task === "square" || task === "square-by" ? [2 * ROOT_3, -2 * ROOT_3] : [];
  return [...all, ...far.map((n) => turned(points, [0, n]))].every(onBoard);
}

/* ---- a classmate's construction ---- */

const changed = (steps: readonly Named[], ...to: readonly Named[]): Named[] =>
  steps.map((s) => to.find(([name]) => name === s[0]) ?? s);
const without = (steps: readonly Named[], name: string) => steps.filter((s) => s[0] !== name);

function versions(task: RoundTask, points: readonly XY[]): Step[][] {
  const all = task === "third" ? triangleVersions(points) : task === "square-by" ? squareVersions(points) : [];
  return all.map((steps) => numbered(STARTS[task].count + STARTS[task].shapes.length, steps));
}

/** Two steps around the circle with the compass as wide as AB, and then the width from B to there. */
function triangleVersions(points: readonly XY[]): Named[][] {
  return ([0, 1] as const).flatMap((which) => {
    // With which = 0, the steps go around one way, and with 1 the other.
    const way = (t: Turn) => turned(points, [t[0], which ? t[1] : -t[1]]);
    const begin: Named[] = [
      ["atB", () => circle(1, [0, 1])],
      ["one", (id) => crossing(2, id.atB, which)],
      ["atOne", (id) => circle(id.one, [0, 1])],
      ["two", (id) => crossing(2, id.atOne, { not: 1 })],
    ];
    const ends: Named[][] = [
      [
        ["wide", (id) => circle(1, [1, id.two])],
        ["three", (id) => crossing(2, id.wide, { not: id.two })],
      ],
      [
        ["wide", (id) => circle(id.two, [1, id.two])],
        ["three", (id) => crossing(2, id.wide, { not: 1 })],
      ],
    ];
    return ends.flatMap((end, n) => {
      const steps = [...begin, ...end];
      const [one, two, three] = [way(HEXAGON[0]), way(HEXAGON[1]), way(HEXAGON[3])];
      const all: Named[][] = [
        changed(steps, ["wide", (id) => circle(n ? id.two : 1, [0, 1])]),
        changed(steps, ["wide", (id) => circle(id.one, [1, id.two])]),
        changed(steps, ["two", (id) => crossing(id.atB, id.atOne, { not: 0 })]),
        changed(steps, ["three", (id) => crossing(2, id.atB, { not: id.one })]),
        without(changed(steps, ["one", () => byEye(2, one)]), "atB"),
        without(changed(steps, ["two", () => byEye(2, two)]), "atOne"),
        without(changed(steps, ["three", () => byEye(2, three)]), "wide"),
      ];
      // Some classmates draw a side as soon as they have it, so the same step isn't always the bad one.
      const side: Named = ["side", (id) => lineOn(1, id.two)];
      return all.flatMap((v) => {
        const at = v.findIndex(([name]) => name === "two") + 1;
        return [v, [...v.slice(0, at), side, ...v.slice(at)]];
      });
    });
  });
}

/**
 * Straight across from B, then matching circles around both, and the line halfway between them for the third corner. The
 * side from B to there is copied on the other side of B.
 */
function squareVersions(points: readonly XY[]): Named[][] {
  return ([0, 1] as const).flatMap((which) =>
    [false, true].flatMap((swap) =>
      ([0, 1] as const).flatMap((end) => {
        const circles: Named[] = [
          ["atB", (id) => circle(1, [1, id.across])],
          ["atAcross", (id) => circle(id.across, [1, id.across])],
        ];
        const steps: Named[] = [
          ["across", () => crossing(3, 2, { not: 1 })],
          ...(swap ? circles.toReversed() : circles),
          ["top", (id) => crossing(id.atB, id.atAcross, which)],
          ["up", (id) => lineOn(0, id.top)],
          ["third", (id) => crossing(2, id.up, end)],
          ["side", (id) => circle(1, [1, id.third])],
          ["fourth", (id) => crossing(2, id.side, { not: id.third })],
        ];
        // The top is to the right of AB for 1, since seen from B it's on the left. The line goes up from A to there.
        const up = which ? -1 : 1;
        const third = turned(points, [0, end ? up : -up]);
        const fourth = turned(points, [0, end ? -up : up]);
        const top = turned(points, [0, up * 2 * ROOT_3]);
        const eyed: Named = ["third", () => byEye(2, third)];
        const [first, second] = swap ? ["atAcross", "atB"] : ["atB", "atAcross"];
        return [
          changed(steps, ["side", () => circle(1, [0, 1])]),
          changed(steps, ["atB", (id) => circle(0, [1, id.across])]),
          changed(steps, ["atAcross", (id) => circle(0, [1, id.across])]),
          ...([0, 1] as const).flatMap((w) => [
            changed(steps, ["fourth", (id) => crossing(id.atB, id.up, w)]),
            changed(steps, ["fourth", (id) => crossing(id.atAcross, id.up, w)]),
          ]),
          without(changed(steps, ["top", (id) => byEye(id[first], top)]), second),
          without(changed(steps, ["fourth", () => byEye(2, fourth)]), "side"),
          [steps[0], eyed, ...steps.slice(6)],
        ];
      }),
    ),
  );
}

export const ROUND: LevelRules<RoundTask> = {
  built: ["hexagon", "third", "square", "eighth"],
  // A hexagon isn't here: with the one width it needs, a circle around the wrong corner still lands on right corners.
  reviewed: ["third", "square-by"],
  corners: { hexagon: 5, third: 2, square: 3 },
  tools: ["halve", "split"],
  claims(task, steps, first) {
    const points = steps.flatMap((s, i) => (s.make === "cross" || s.make === "on" ? [first + i] : []));
    return task === "square-by" ? [points[0], ...points.slice(-2)] : points.slice(-2);
  },
  starts: STARTS,
  goals: {
    hexagon: allAt(HEXAGON),
    third: allAt(TRIANGLE),
    square: allAt(SQUARE_AT),
    eighth: anyOf(allAt([[ROOT_2, ROOT_2]]), allAt([[ROOT_2, -ROOT_2]])),
    "square-by": allAt(SQUARE_AT),
  },
  almost: {
    third: { goal: allAt([HEXAGON[0], HEXAGON[4]]), mistake: "one-step-corners" },
    square: {
      goal: anyOf(allAt([HEXAGON[0], HEXAGON[2], HEXAGON[3]]), allAt([HEXAGON[1], HEXAGON[2], HEXAGON[4]])),
      mistake: "not-square",
    },
    eighth: { goal: anyOf(allAt([SQUARE_AT[0]]), allAt([SQUARE_AT[2]])), mistake: "quarter-not-eighth" },
  },
  plan: {
    // The fourth corner's circle is as wide as from B to the third corner, which is always the sixth step.
    "square-by": [
      [1, 4],
      [1, 9],
    ],
  },
  usual: {
    hexagon: [
      [
        lineOn(0, 1),
        crossing(2, 3, { not: 1 }),
        circle(1, [0, 1]),
        crossing(2, 5, 0),
        crossing(2, 5, 1),
        circle(4, [0, 4]),
        crossing(2, 8, 0),
        crossing(2, 8, 1),
      ],
    ],
    third: [[circle(1, [0, 1]), crossing(2, 3, 0), circle(4, [0, 1]), crossing(2, 5, { not: 1 }), circle(1, [1, 6])]],
  },
  tryPoints(rand) {
    const at = inBox(rand);
    return [at([-1, 1], [-1, 1]), at([-3.6, 3.6], [-3.6, 3.6])];
  },
  fits,
  versions,
};
