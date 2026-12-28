/**
 * One turn of one board: everyone's moves happen together. The answer never depends on the order the blocks are listed
 * in, except that when two could reappear on the same cell the lower slot goes first.
 *
 *  1. Every block on the board has a place it's heading for, or none.
 *  2. Again and again until nothing changes, a moving block bounces back if
 *       overlap: it would land where another moving block lands (both bounce)
 *       swap:    it and another moving block would trade places (both bounce)
 *       blocked: it would land on a block that isn't going anywhere
 *     A block that bounced isn't going anywhere, so it can stop the one behind it in the next pass. Following a block
 *     that really does move away is fine.
 *  3. The moves that are left happen. Then blocks over a gap, or standing on a fragile tile, fall.
 *  4. A block standing on its own goal docks.
 *  5. A block that was off the board comes back to its start, if nothing is there now.
 */
import { type Block, type BoardMap, type Direction, falls, isDocked, overlaps, roll, standing } from "./board";

export type Why = "overlap" | "swap" | "blocked";
export interface Bounce {
  slot: number;
  why: Why;
  /** The slots it ran into, lowest first. */
  with: number[];
}

export type Outcome =
  | "moved"
  | "bounced"
  | "stayed"
  | "fell"
  | "docked"
  /** Back on its start. */
  | "spawned"
  /** Something is on its start, so it's still off the board. */
  | "delayed";

export interface Step {
  slot: number;
  /** Null if it was off the board. */
  from: Block | null;
  /** Null for a block that waits or has no move. */
  roll: Direction | null;
  end: Outcome;
  /** Where it's left, or for a fall or a dock, where that happened. Null only if it's delayed. */
  to: Block | null;
}

export interface Resolution {
  /** In slot order. */
  steps: Step[];
  /** Who bounced in each pass. The second pass and later are knock-on effects. */
  waves: Bounce[][];
}

export interface Mover {
  slot: number;
  at: Block | null;
  roll: Direction | null;
  /** Drones have no goal of their own. */
  docks: boolean;
}

export function resolveTurn(map: BoardMap, movers: readonly Mover[]): Resolution {
  const all = [...movers].sort((a, b) => a.slot - b.slot);
  const going = new Map<number, Block>();
  for (const m of all) if (m.at && m.roll) going.set(m.slot, roll(m.at, m.roll));

  const waves: Bounce[][] = [];
  for (;;) {
    const wave: Bounce[] = [];
    for (const m of all) {
      const to = going.get(m.slot);
      if (!to) continue;
      const hits: Record<Why, number[]> = { overlap: [], swap: [], blocked: [] };
      for (const other of all) {
        if (other.slot === m.slot || !other.at) continue;
        const theirs = going.get(other.slot);
        if (!theirs) {
          if (overlaps(to, other.at)) hits.blocked.push(other.slot);
        } else if (overlaps(to, theirs)) hits.overlap.push(other.slot);
        else if (overlaps(to, other.at) && overlaps(theirs, m.at!)) hits.swap.push(other.slot);
      }
      const why = (["overlap", "swap", "blocked"] as const).find((w) => hits[w].length);
      if (why)
        wave.push({ slot: m.slot, why, with: [...hits.overlap, ...hits.swap, ...hits.blocked].sort((a, b) => a - b) });
    }
    if (!wave.length) break;
    for (const b of wave) going.delete(b.slot);
    waves.push(wave);
  }

  const steps = all.map((m): Step => {
    const { slot, at: from, roll } = m;
    if (!from) return { slot, from, roll: null, end: "delayed", to: null };
    const to = going.get(slot);
    if (!to) return { slot, from, roll, end: roll ? "bounced" : "stayed", to: from };
    if (falls(map, to)) return { slot, from, roll, end: "fell", to };
    return { slot, from, roll, end: m.docks && isDocked(to, map.slots[slot].goal) ? "docked" : "moved", to };
  });

  for (const s of steps) {
    if (s.end !== "delayed") continue;
    const start = standing(map.slots[s.slot].start);
    if (!steps.some((o) => placeAfter(o) && overlaps(placeAfter(o)!, start)))
      Object.assign(s, { end: "spawned", to: start });
  }
  return { steps, waves };
}

/** Where a block is once the turn is over. Null if it's off the board. */
export const placeAfter = (s: Step): Block | null => (s.end === "fell" || s.end === "docked" ? null : s.to);
