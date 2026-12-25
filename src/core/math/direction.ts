/**
 * Directions as vectors (run, rise), which is slope without dividing. Vertical lines need no special case, and
 * whole numbers keep every answer exact.
 */
import type { Direction, LatticePoint } from "./line";

/** 0 when two directions are parallel. */
export const cross = (a: Direction, b: Direction): number => a.run * b.rise - a.rise * b.run + 0;
/** 0 when two directions are perpendicular. */
export const dot = (a: Direction, b: Direction): number => a.run * b.run + a.rise * b.rise + 0;

export const isParallel = (a: Direction, b: Direction): boolean => cross(a, b) === 0;
export const isPerpendicular = (a: Direction, b: Direction): boolean => dot(a, b) === 0;

export type Relation = "parallel" | "perpendicular" | null;
export const relate = (a: Direction, b: Direction): Relation =>
  isParallel(a, b) ? "parallel" : isPerpendicular(a, b) ? "perpendicular" : null;

/** The same line, pointing right, or straight up. */
export const rightward = ({ rise, run }: Direction): Direction =>
  run < 0 || (run === 0 && rise < 0) ? { rise: -rise + 0, run: -run } : { rise, run };

/** A line as a point on it and a direction. */
export interface PlacedLine extends Direction {
  readonly from: LatticePoint;
}

const placed = (from: LatticePoint, d: Direction): PlacedLine => ({ from, ...rightward(d) });

/** Reflect across the y-axis: x becomes −x, so slope m becomes −m. */
export const mirrorLine = ({ from: [x, y], rise, run }: PlacedLine): PlacedLine =>
  placed([-x + 0, y], { rise, run: -run + 0 });

/** Reflect across y = x: x and y trade places, so slope m becomes 1/m. */
export const swapLine = ({ from: [x, y], rise, run }: PlacedLine): PlacedLine =>
  placed([y, x], { rise: run, run: rise });

/** Slide a line. The slope stays the same, and the intercept changes. */
export const slideLine = ({ from: [x, y], rise, run }: PlacedLine, [dx, dy]: LatticePoint): PlacedLine => ({
  from: [x + dx, y + dy],
  rise,
  run,
});
