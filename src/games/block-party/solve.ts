/** Shortest paths for one block on an empty board. */
import { type Block, type BoardMap, type Cell, type Direction, DIRECTIONS, falls, isDocked, roll, sizeOf, standing } from "./board"; // prettier-ignore

const ORIENTS = { stand: 0, lieX: 1, lieY: 2 } as const;
/** A number for each place a block can be. */
export const placeId = ({ x, y, orient }: Block, width: number) => (y * width + x) * 3 + ORIENTS[orient];

export interface Solution {
  /** The fewest rolls from the start to standing on the goal. */
  dstar: number;
  path: Direction[];
}

/** The fewest rolls from the slot's start to its goal, and one way to do it. Null if there's no way. */
export function solve(map: BoardMap, slot: number): Solution | null {
  const { start, goal } = map.slots[slot];
  return shortest(map, standing(start), goal);
}

export function shortest(map: BoardMap, from: Block, goal: Cell): Solution | null {
  const { width } = sizeOf(map);
  const seen = new Set([placeId(from, width)]);
  let edge: { at: Block; path: Direction[] }[] = [{ at: from, path: [] }];
  while (edge.length) {
    const next: typeof edge = [];
    for (const { at, path } of edge) {
      if (isDocked(at, goal)) return { dstar: path.length, path };
      for (const d of DIRECTIONS) {
        const to = roll(at, d);
        if (falls(map, to) || seen.has(placeId(to, width))) continue;
        seen.add(placeId(to, width));
        next.push({ at: to, path: [...path, d] });
      }
    }
    edge = next;
  }
  return null;
}

/** Every place a block can get to from here without falling. */
export function reachable(map: BoardMap, from: Block): Block[] {
  const { width } = sizeOf(map);
  const seen = new Set([placeId(from, width)]);
  const found = [from];
  for (const at of found)
    for (const d of DIRECTIONS) {
      const to = roll(at, d);
      if (falls(map, to) || seen.has(placeId(to, width))) continue;
      seen.add(placeId(to, width));
      found.push(to);
    }
  return found;
}

/**
 * How far every place is from standing on the goal, by `placeId`. `extra` makes some places cost more to enter, so a
 * path can go around trouble. Places with no way there are missing.
 */
export function distances(map: BoardMap, goal: Cell, extra: (b: Block) => number = () => 0): Map<number, number> {
  const { width } = sizeOf(map);
  const best = new Map<number, number>([[placeId(standing(goal), width), 0]]);
  // Buckets by distance: costs are small whole numbers. Every roll can be undone, so searching backward is easy.
  const buckets: Block[][] = [[standing(goal)]];
  for (let d = 0; d < buckets.length; d++)
    for (const at of buckets[d] ?? []) {
      if (best.get(placeId(at, width)) !== d) continue;
      const cost = d + 1 + extra(at);
      for (const dir of DIRECTIONS) {
        const from = roll(at, dir);
        if (falls(map, from)) continue;
        const id = placeId(from, width);
        if ((best.get(id) ?? Infinity) <= cost) continue;
        best.set(id, cost);
        (buckets[cost] ??= []).push(from);
      }
    }
  return best;
}
