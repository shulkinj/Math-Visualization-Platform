/** Where things go on the board, in units of one number's width, from the middle. */
export type Point = readonly [x: number, y: number];

/** `n` numbers in a ring from the top: a diamond when there are four. */
export const ring = (n: number, radius: number): Point[] =>
  Array.from({ length: n }, (_, i) => {
    const turn = (i / n) * 2 * Math.PI;
    return [Math.sin(turn) * radius, -Math.cos(turn) * radius];
  });

export interface Shape {
  /** From the middle of a group to its numbers. */
  radius: number;
  /** From the middle of the board to each group. */
  apart: number;
  /** From the middle of a group to the edge of what's drawn behind it. */
  edge: number;
}
/** By how many numbers are in a group. The closest that groups can be without touching. */
export const SHAPES: Record<number, Shape> = {
  4: { radius: 0.88, apart: 2.02, edge: 1.62 },
  5: { radius: 1, apart: 2.25, edge: 1.58 },
  6: { radius: 1.1, apart: 2.33, edge: 1.63 },
};
/** The last group is bigger, with room outside it for how each number was made. */
export const LAST_RADIUS = 1.25;

/** The middles of the groups: top, right, bottom and left, or just one in the middle. */
export const middles = (groups: number, apart: number): Point[] => (groups === 1 ? [[0, 0]] : ring(groups, apart));

/** Outside the last group. Beside it, they go under its numbers, until it's done and there's room next to its answer. */
const OUTSIDE: Point[] = [
  [0, -2.3],
  [2.05, 1],
  [0, 2.3],
  [-2.05, 1],
];

/** Where a group's fact is written once it's found: under its number, or outside the last group. */
export function noteAt(group: number, middle: Point, gathered: boolean, finished: boolean): Point {
  if (!gathered) return [middle[0], middle[1] + 1.05];
  const [x, y] = OUTSIDE[group];
  return finished && x !== 0 ? [Math.sign(x) * 2.45, 0] : [x, y];
}

/** a + b = c in a row, with the numbers a little smaller. */
export const ROW: readonly [Point, Point, Point] = [
  [-1.12, 0],
  [0, 0],
  [1.12, 0],
];
export const ROW_SCALE = 0.8;
