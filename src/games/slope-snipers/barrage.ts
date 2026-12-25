import type { Point } from "./board";

/** Timing for the reveal, in seconds. Shots go off one after another, so the class can follow each one. */
export const OPENING = 0.8;
export const FLIGHT = 1;
/** Extra time at the start of a stormy reveal, to watch the lines bend before they fire. */
export const STORM_TIME = 2.6;
/** However many ships fire, the last one goes off this long after the first. */
const LONGEST_WAIT = 3;

export const startOf = (index: number, count: number) =>
  OPENING + index * Math.min(0.5, LONGEST_WAIT / Math.max(1, count - 1));

/** When every shot has landed and the results can be read. */
export const barrageLength = (count: number) => (count ? startOf(count - 1, count) : OPENING) + FLIGHT;

/** How far along its way out a shot is when it passes `target`, from 0 to 1. Shots fly at a steady speed. */
export function passes(base: Point, target: Point, ends: readonly (readonly [number, number])[]): number {
  const away = (p: readonly [number, number]) => [p[0] - base[0], p[1] - base[1]];
  const [tx, ty] = away(target);
  const end = ends.map(away).find(([x, y]) => x * tx + y * ty > 0);
  return end ? Math.min(1, Math.hypot(tx, ty) / Math.hypot(end[0], end[1])) : 0;
}
