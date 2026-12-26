/** Floating treasure: chests everyone can see, for whoever fires through one alone. Shields and drifts don't touch them. */
import { isOnLine, pick } from "../../../core/math";
import { directionTo, type Point } from "../board";
import type { PlacedLine } from "./events";

export interface FloatingChest {
  at: Point;
  value: 1 | 3;
}

/** The chests afloat in a game with one, two or three of them. */
const VALUES = [3, 1, 1] as const;
export const MAX_CHESTS = VALUES.length;

/** A finished chest: who hit it, by slot. If they weren't all on one side, it sank and paid nobody. */
export type Claim = [volley: number, x: number, y: number, value: number, slots: number[], sunk: 0 | 1];

/** Someone who might go for a chest. Teammates share a group. */
export interface Captain {
  group: string;
  base: Point;
}

/** How many sides have a line to this point. */
export const sidesReaching = (p: Point, captains: Captain[]): number =>
  new Set(captains.filter((c) => directionTo(c.base, p)).map((c) => c.group)).size;

const near = (a: Point, b: Point, gap: number) => Math.abs(a[0] - b[0]) < gap && Math.abs(a[1] - b[1]) < gap;

/**
 * Keep the chests still afloat and replace the rest. A 3-coin chest goes where at least two sides can hit it. This
 * never looks at the hidden vaults: a chest that avoided them would give something away.
 */
export function floatChests(
  rng: () => number,
  size: number,
  count: number,
  afloat: FloatingChest[],
  captains: Captain[],
): FloatingChest[] {
  // Someone leaving can put a chest out of everyone's reach.
  const chests = afloat.filter((c) => sidesReaching(c.at, captains) > 0);
  const missing: FloatingChest["value"][] = VALUES.slice(0, count);
  for (const c of chests) missing.splice(missing.indexOf(c.value), 1);
  for (const value of missing) {
    const taken = [...captains.map((c) => c.base), ...chests.map((c) => c.at)];
    const spots: { at: Point; sides: number }[] = [];
    for (let x = -size; x <= size; x++)
      for (let y = -size; y <= size; y++) {
        const at: Point = [x, y];
        if (!taken.some((t) => near(at, t, 1))) spots.push({ at, sides: sidesReaching(at, captains) });
      }
    const reachable = spots.filter((s) => s.sides >= (value === 3 ? 2 : 1));
    const usable = reachable.length ? reachable : spots.filter((s) => s.sides > 0);
    // Clear of the ships, if there's room.
    const roomy = usable.filter((s) => !taken.some((t) => near(s.at, t, 2)));
    if (usable.length) chests.push({ at: pick(rng, roomy.length ? roomy : usable).at, value });
  }
  return chests;
}

/** Which fired lines hit which chests. `sunk` when more than one side did. */
export function hitChests(
  chests: FloatingChest[],
  shots: { id: string; group: string; path: PlacedLine }[],
): { chest: FloatingChest; by: string[]; sunk: boolean }[] {
  return chests.flatMap((chest) => {
    const through = shots.filter((s) => isOnLine(s.path.from, s.path, chest.at));
    if (!through.length) return [];
    return [
      {
        chest,
        by: [...new Set(through.map((s) => s.id))],
        sunk: new Set(through.map((s) => s.group)).size > 1,
      },
    ];
  });
}
