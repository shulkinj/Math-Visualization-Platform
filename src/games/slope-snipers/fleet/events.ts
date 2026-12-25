/** Storms: events announced before anyone plans. They change where lines or vaults end up. */
import { mirrorLine, pick, slideLine, swapLine, type Direction } from "../../../core/math";
import type { Point } from "../board";

export interface PlacedLine extends Direction {
  from: Point;
}

export const STORMS = ["mirror", "swap", "drift"] as const;
export type Storm = (typeof STORMS)[number];

/** One event of the game so far. A drift carries how far every vault moves. */
export type StormEntry =
  [volley: number, storm: "mirror" | "swap"] | [volley: number, storm: "drift", dx: number, dy: number];

/** What a view or a state knows about storms. */
export interface Weather {
  storms: StormEntry[];
  round: number;
  phase: string;
}

export const stormAt = (storms: StormEntry[], volley: number): StormEntry | null =>
  storms.find((e) => e[0] === volley) ?? null;

export const driftOf = (e: StormEntry | null): Point | null => (e?.[1] === "drift" ? [e[2], e[3]] : null);

/** Make an event. A drift goes 1 to 3 squares each way. */
export function makeStorm(rng: () => number, volley: number, storm: Storm): StormEntry {
  const step = () => (1 + Math.floor(rng() * 3)) * (rng() < 0.5 ? -1 : 1);
  return storm === "drift" ? [volley, storm, step(), step()] : [volley, storm];
}

export const pickStorm = (rng: () => number, volley: number, enabled: readonly Storm[]): StormEntry | null =>
  enabled.length ? makeStorm(rng, volley, pick(rng, enabled as Storm[])) : null;

/** Where a chosen line really goes. A drift moves vaults, not lines. */
export function effectiveLine(e: StormEntry | null, from: Point, { rise, run }: Direction): PlacedLine {
  const line = { from, rise, run };
  const out = e?.[1] === "mirror" ? mirrorLine(line) : e?.[1] === "swap" ? swapLine(line) : line;
  return out as PlacedLine;
}

/** Where a vault ends up. One that would leave the board, or land on a ship, stays where it is. */
export function drifted([x, y]: Point, drift: Point | null, size: number, bases: Point[]): Point {
  if (!drift) return [x, y];
  const to: Point = [x + drift[0], y + drift[1]];
  return to.some((c) => Math.abs(c) > size) || bases.some((b) => String(b) === String(to)) ? [x, y] : to;
}

/** How far vaults have drifted since a volley's shots landed. A drift that has only been announced doesn't count yet. */
export function driftSince({ storms, round, phase }: Weather, volley: number): Point {
  const done = phase === "plan" ? round - 1 : round;
  return storms.reduce<Point>(
    ([x, y], e) => {
      const d = e[0] > volley && e[0] <= done ? driftOf(e) : null;
      return d ? [x + d[0], y + d[1]] : [x, y];
    },
    [0, 0],
  );
}

/**
 * Where to look now for whatever a line found: the line as it really flew, moved along with every drift since.
 * "The vault is on y = 2x − 1" becomes "the vault is on y = 2x − 9".
 */
export const clueLine = (w: Weather, volley: number, from: Point, d: Direction) =>
  slideLine(effectiveLine(stormAt(w.storms, volley), from, d), driftSince(w, volley)) as PlacedLine;

/** What happens after everyone has locked in, in this order. Shown to students, and `resolveVolley` follows it. */
export const ORDER = [
  "Vaults move to their new spots.",
  "If there's a drift, every vault drifts.",
  "Shields go up.",
  "A mirror or swap storm bends the lines.",
  "Every shot and scan lands at once.",
  "Coins change hands.",
  "Anyone out of coins gets a fresh start next volley.",
] as const;
