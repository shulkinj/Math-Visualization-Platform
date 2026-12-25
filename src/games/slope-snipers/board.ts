/** Lines, targets and board building for Slope Snipers. Whole numbers and exact fractions only. */
import { gcdInt, isOnLine, lineThrough, pick, shuffle, type Direction, type LatticePoint } from "../../core/math";

export const SIZE = 10;
export const MAX_RISE = 6;
export const MAX_RUN = 6;
/** Straight up and down. */
export const VERTICAL: Direction = { rise: 1, run: 0 };

export type Point = [x: number, y: number];

export interface Target {
  at: Point;
  value: 1 | 2;
}

export interface Board {
  /** One per player, in player order. */
  bases: Point[];
  targets: Target[];
}

export const isAllowed = ({ rise, run }: Direction): boolean =>
  Number.isInteger(rise) &&
  Number.isInteger(run) &&
  (run === 0 ? rise === 1 : run >= 1 && run <= MAX_RUN && Math.abs(rise) <= MAX_RISE);

/** Every different line a player can choose, once each: 2/4 is the same line as 1/2. */
export const DIRECTIONS: Direction[] = [VERTICAL];
for (let run = 1; run <= MAX_RUN; run++)
  for (let rise = -MAX_RISE; rise <= MAX_RISE; rise++) if (gcdInt(rise, run) === 1) DIRECTIONS.push({ rise, run });

/** The exact equation of a player's line. */
export const equationOf = (base: LatticePoint, d: Direction) => lineThrough(base, d);

/** A line is good if it goes through at least this many targets. */
export const GOOD = 3;

export const goodLines = (base: Point, targets: Target[]): Direction[] =>
  DIRECTIONS.filter((d) => targets.filter((t) => isOnLine(base, d, t.at)).length >= GOOD);

/** For each target, how many players have a good line through it. */
export const goodLineCounts = ({ bases, targets }: Board): number[] => {
  const lines = bases.map((b) => goodLines(b, targets));
  return targets.map((t) => bases.filter((b, i) => lines[i].some((d) => isOnLine(b, d, t.at))).length);
};

/** The promises every board keeps. A pod that has shrunk to one player can't have contested targets. */
export function boardProblem(board: Board): string | null {
  const { bases, targets } = board;
  const all = [...bases, ...targets.map((t) => t.at)];
  if (new Set(all.map(String)).size !== all.length) return "two points are in the same place";
  if (all.some((p) => p.some((c) => !Number.isInteger(c) || Math.abs(c) > SIZE))) return "a point is off the grid";
  if (bases.some((b) => goodLines(b, targets).length === 0)) return "a player has no line through 3 targets";
  const counts = goodLineCounts(board);
  if (bases.length > 1 && !counts.some((n) => n >= 2)) return "no target is worth fighting over";
  if (!counts.includes(0)) return "there is no decoy";
  return null;
}

const inside = (p: Point) => Math.abs(p[0]) <= SIZE && Math.abs(p[1]) <= SIZE;
const same = (a: Point, b: Point) => a[0] === b[0] && a[1] === b[1];

/** The whole-number points on a line, other than the base. */
function latticeOn(base: Point, d: Direction): Point[] {
  const out: Point[] = [];
  for (const way of [1, -1])
    for (let k = way; ; k += way) {
      const p: Point = [base[0] + k * d.run, base[1] + k * d.rise];
      if (!inside(p)) break;
      out.push(p);
    }
  return out;
}

/** The choosable direction from a base to a point, or null. */
export function directionTo(base: Point, p: Point): Direction | null {
  let run = p[0] - base[0];
  let rise = p[1] - base[1];
  const g = gcdInt(rise, run);
  if (g === 0) return null;
  const flip = run < 0 || (run === 0 && rise < 0) ? -1 : 1;
  run = (run / g) * flip + 0;
  rise = (rise / g) * flip + 0;
  return isAllowed({ rise, run }) ? { rise, run } : null;
}

/** Build a board for `count` players. The same random numbers always give the same board. */
export function makeBoard(rng: () => number, count: number): Board {
  for (let attempt = 0; attempt < 5000; attempt++) {
    const board = tryBoard(rng, count);
    if (board && !boardProblem(board)) return board;
  }
  throw new Error(`Couldn't build a board for ${count} players`);
}

function tryBoard(rng: () => number, count: number): Board | null {
  const int = (max: number) => Math.floor(rng() * (2 * max + 1)) - max;
  const point = (max = SIZE): Point => [int(max), int(max)];

  const bases: Point[] = [];
  for (let tries = 0; bases.length < count; tries++) {
    if (tries > 200) return null;
    const p = point(8);
    if (bases.every((b) => Math.max(Math.abs(b[0] - p[0]), Math.abs(b[1] - p[1])) >= 3)) bases.push(p);
  }

  const points: Point[] = [];
  const add = (p: Point) => {
    if (![...bases, ...points].some((q) => same(p, q))) points.push(p);
  };
  const free = (base: Point, d: Direction) => latticeOn(base, d).filter((p) => !bases.some((b) => same(b, p)));

  /** Give a player a line with three targets, through `via` if there is one. */
  const giveLine = (i: number, d: Direction, via?: Point) => {
    const rest = shuffle(
      rng,
      free(bases[i], d).filter((p) => !via || !same(p, via)),
    );
    for (const p of [...(via ? [via] : []), ...rest].slice(0, GOOD)) add(p);
  };

  // Pair players up around a shared target, so the best line for one gets in the way of another.
  const order = shuffle(
    rng,
    bases.map((_, i) => i),
  );
  const shared: Point[] = [];
  for (let k = 0; k + 1 < order.length; k += 2) {
    const [a, b] = [order[k], order[k + 1]];
    for (let tries = 0; ; tries++) {
      if (tries > 300) return null;
      const t = point();
      const da = directionTo(bases[a], t);
      const db = directionTo(bases[b], t);
      if (!da || !db || bases.some((p) => same(p, t))) continue;
      if (free(bases[a], da).length < GOOD || free(bases[b], db).length < GOOD) continue;
      giveLine(a, da, t);
      giveLine(b, db, t);
      shared.push(t);
      break;
    }
  }
  if (order.length % 2) {
    const i = order.at(-1)!;
    const usable = DIRECTIONS.filter((d) => free(bases[i], d).length >= GOOD);
    if (!usable.length) return null;
    giveLine(i, pick(rng, usable));
  }

  // Decoys: tempting points that are on nobody's good line.
  for (let i = 0; i < 2 + Math.floor(count / 3); i++) add(point());

  // One contested target is golden, and so are one or two others.
  const golden = [...shared.slice(0, 1), ...shuffle(rng, points).slice(0, 1 + Math.floor(count / 4))];
  const targets = points
    .map((at): Target => ({ at, value: golden.some((g) => same(g, at)) ? 2 : 1 }))
    // Sorted, so the order doesn't give away which targets are decoys.
    .sort((p, q) => p.at[0] - q.at[0] || p.at[1] - q.at[1]);
  return { bases, targets };
}
