import {
  crossings,
  draw,
  gap,
  gap2,
  givenCount,
  sameLength,
  samePlace,
  turnTo,
  type Arc,
  type Figure,
  type Goal,
  type Start,
  type Step,
  type Which,
  type XY,
} from "../../core/constructions";
import { mulberry32 } from "../../core/math";

export const placeOf = (figure: Figure, id: number): XY | null => {
  const thing = figure[id];
  return thing?.kind === "point" ? thing.at : null;
};

/** The point is as far from both ends of the segment as they are from each other.
 */
export const equalSides: Goal = (figure, answer, size) => {
  const [a, b, c] = [0, 1, answer[0]].map((id) => placeOf(figure, id));
  if (answer.length !== 1 || !a || !b || !c) return false;
  return sameLength(gap(a, c), gap(a, b), size) && sameLength(gap(b, c), gap(a, b), size);
};

/** The point is halfway between the first two. */
export const middle: Goal = (figure, answer, size) => {
  const [a, b, m] = [0, 1, answer[0]].map((id) => placeOf(figure, id));
  return answer.length === 1 && !!a && !!b && !!m && samePlace(m, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], size);
};

/** The point is as far from one given point as from another. */
export const evenFrom =
  (i: number, j: number): Goal =>
  (figure, answer, size) => {
    const [a, b, p] = [i, j, answer[0]].map((id) => placeOf(figure, id));
    return answer.length === 1 && !!a && !!b && !!p && sameLength(gap(p, a), gap(p, b), size);
  };

/** The point is on the line that cuts the angle at the first point in half, and isn't the corner itself. */
export const halvesAngle: Goal = (figure, answer, size) => {
  const [a, b, c, p] = [0, 1, 2, answer[0]].map((id) => placeOf(figure, id));
  if (answer.length !== 1 || !a || !b || !c || !p || samePlace(a, p, size)) return false;
  // One step along each side, together, goes along the middle.
  const [ab, ac] = [gap(a, b), gap(a, c)];
  const way = [0, 1].map((k) => (b[k] - a[k]) / ab + (c[k] - a[k]) / ac);
  const off = way[0] * (p[1] - a[1]) - way[1] * (p[0] - a[0]);
  return sameLength(off / Math.sqrt(way[0] ** 2 + way[1] ** 2), 0, size);
};

/** How far the board shows from its middle. Both circles of any start fit inside it. */
export const REACH = 5;

const SEGMENT = { make: "line", through: [0, 1], extent: "segment" } as const;

/** A segment to build on, turned any way, near the middle of the board. The same number always gives the same one. */
export function segmentStart(seed: number): Start {
  const rand = mulberry32(seed);
  for (;;) {
    const spot = () => Math.round((rand() - 0.5) * 36) / 10;
    const points: XY[] = [
      [spot(), spot()],
      [spot(), spot()],
    ];
    const long = gap(points[0], points[1]);
    const fits = points.every((p) => p.every((n) => Math.abs(n) + long <= REACH - 0.05));
    if (long >= 2.9 && long <= 3.4 && fits) return { points, shapes: [SEGMENT] };
  }
}

const POINTS: XY[] = [
  [-1.55, -0.35],
  [1.6, 0.25],
];
const BOTH = [
  { make: "circle", center: 0, width: [0, 1] },
  { make: "circle", center: 1, width: [1, 0] },
] as const;
/** The finished triangle, with its corner at number 5. */
export const TRIANGLE: { start: Start; steps: readonly Step[]; corner: number } = {
  start: { points: POINTS, shapes: [SEGMENT] },
  steps: [...BOTH, { make: "cross", of: [3, 4], which: 1 }],
  corner: 5,
};
/** The segment with both circles already there, at numbers 3 and 4. */
export const HALF: Start = { points: POINTS, shapes: [SEGMENT, ...BOTH] };
/**
 * An angle whose marked points aren't the same distance from its corner, so joining those two isn't enough. It's
 * well away from 60°, where two crossings would land almost on top of each other.
 */
export const ANGLE: Start = {
  points: [
    [-3, -2.6],
    [0.2, -2.3],
    [-2.7, -0.2],
  ],
  shapes: [
    { make: "line", through: [0, 1], extent: "ray" },
    { make: "line", through: [0, 2], extent: "ray" },
  ],
};
/** A circle around the first point, through the second. */
export const ROUND: Start = {
  points: [
    [0, 0],
    [3.3, 0],
  ],
  shapes: [{ make: "circle", center: 0, width: [0, 1] }, SEGMENT],
};

export const AROUND = 6;
/** The number of each mark on the circle: the point it starts from, then the end of each step but the last. */
export const markAt = (n: number) => (n === 0 ? 1 : givenCount(ROUND) + 2 * n - 1);
/** Walks the compass around its own circle: a short arc across it, and a mark where they cross. */
export function walkSteps(start: Start, count: number): Step[] {
  const steps: Step[] = [];
  for (let n = 0; n < count; n++) {
    const center = markAt(n);
    const bare: Step = { make: "circle", center, width: [0, 1] };
    const id = givenCount(start) + steps.length;
    const which: Which = n === 0 ? 1 : { not: markAt(n - 1) };
    const cross: Step = { make: "cross", of: [2, id], which };
    const figure = draw(start, [...steps, bare, cross]);
    const [hub, edge, from, to] = [0, 1, center, id + 1].map((i) => placeOf(figure, i)!);
    const turn = turnTo(from, [hub, edge], to) - 0.05;
    const begin = turn < 0 ? turn + 1 : turn;
    const arcs: Arc[] = [[begin, begin + 0.1]];
    // The last step comes back to a point that's already there.
    steps.push({ ...bare, arcs }, ...(n < AROUND - 1 ? [cross] : []));
  }
  return steps;
}

/** How two circles meet, going by how far apart their centers are and how wide each is. */
export type Meeting = "apart" | "touch" | "twice" | "within";
export function meeting(between: number, a: number, b: number): Meeting {
  const near = (x: number, y: number) => Math.abs(x - y) < 1e-9;
  if (near(a + b, between) || near(Math.abs(a - b), between)) return "touch";
  return a + b < between ? "apart" : Math.abs(a - b) > between ? "within" : "twice";
}

/** Somewhere to take the second point that a corner placed by eye can't follow: around the first, away from the corner. */
export function carryOff([a, b]: readonly XY[], corner: XY): XY {
  const [ux, uy, vx, vy] = [b[0] - a[0], b[1] - a[1], corner[0] - a[0], corner[1] - a[1]];
  const side = ux * vy - uy * vx > 0 ? -1 : 1;
  const far = (at: XY) => Math.max(...at.map(Math.abs));
  // Away from the corner if there's room, and towards it if not.
  const tries = [side, -side].flatMap((way) =>
    [1.15, 0.8].map((long): XY => {
      const [c, s] = [0.77 * long, 0.64 * way * long];
      return [a[0] + c * ux - s * uy, a[1] + s * ux + c * uy];
    }),
  );
  return tries.find((at) => far(at) <= REACH - 0.6 && gap2(at, corner) > 0.5) ?? tries[1];
}

/** Where the two given circles of a start cross. */
export const crossingsOf = (figure: Figure, i: number, j: number) =>
  crossings(figure[i], figure[j]).filter((at) => at !== null);
