/** Where things go on the board, in units of one number's width, from the middle. */
export type Point = readonly [x: number, y: number];

/** Four places in a diamond: top, right, bottom and left. */
export const diamond = (radius: number): Point[] => [
  [0, -radius],
  [radius, 0],
  [0, radius],
  [-radius, 0],
];

/** From the middle of a group to its numbers. */
export const RADIUS = 0.88;
/** From the middle of the board to each group. The closest that groups can be without touching. */
export const APART = 2.02;
/** From the middle of a group to the corners of what's drawn behind it. */
export const EDGE = 1.62;
/** The last group is bigger, with room outside it for how each number was made. */
export const LAST_RADIUS = 1.25;

/** The middles of the groups: a diamond of them, or just one in the middle. */
export const middles = (groups: number): Point[] => (groups === 1 ? [[0, 0]] : diamond(APART));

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
