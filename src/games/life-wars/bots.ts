/** Bots. They get only a student's view, and test placements exactly as a student can. */
import { countAlone, packZone, unpackZone, ZONE, ZONE_CELLS } from "../../core/life";
import { pick } from "../../core/math";
import type { BotLevel } from "../../multiplayer/game";
import type { Action } from "./rules";
import type { PlayerView } from "./views";

/** How many placements each level tries before choosing its best. */
export const TRIES: Record<BotLevel, number> = { easy: 1, medium: 5, hard: 20 };

/** `count` cells that touch each other, since loners die at once. */
export function clump(count: number, wild: readonly number[], rng: () => number): number[] {
  for (let tries = 0; tries < 50; tries++) {
    const cells = [(2 + Math.floor(rng() * 4)) * ZONE + 2 + Math.floor(rng() * 4)];
    if (wild.includes(cells[0])) continue;
    for (let i = 0; i < 200 && cells.length < count; i++) {
      const from = pick(rng, cells);
      const x = (from % ZONE) + Math.floor(rng() * 3) - 1;
      const y = Math.floor(from / ZONE) + Math.floor(rng() * 3) - 1;
      const at = y * ZONE + x;
      if (x >= 0 && y >= 0 && x < ZONE && y < ZONE && !cells.includes(at) && !wild.includes(at)) cells.push(at);
    }
    if (cells.length === count) return cells;
  }
  return [];
}

/** The best of `tries` placements, each a new clump or the best so far with one cell moved. */
export function search(
  { cells: count, wild, generations }: { cells: number; wild: readonly number[]; generations: number },
  tries: number,
  rng: () => number,
): number[] {
  let best = clump(count, wild, rng);
  let most = tries > 1 ? countAlone(best, wild, generations) : 0;
  for (let i = 1; i < tries; i++) {
    let next = [...best];
    const to = Math.floor(rng() * ZONE_CELLS);
    if (!best.length || rng() < 0.3 || best.includes(to) || wild.includes(to)) next = clump(count, wild, rng);
    else next[Math.floor(rng() * next.length)] = to;
    const held = countAlone(next, wild, generations);
    if (held >= most) [best, most] = [next, held];
  }
  return best;
}

/** Plays with this way of choosing cells, and waits whenever there's nothing to do. */
export function playWith(v: PlayerView, choose: (wild: number[]) => number[]): Action | null {
  if (v.phase === "intro") return v.ready ? null : { type: "ready" };
  if (v.phase !== "place" || !v.playing || v.locked) return null;
  return { type: "lock", round: v.round, cells: packZone(choose(unpackZone(v.wild)!)) };
}

export const playBot = (v: PlayerView, level: BotLevel, rng: () => number): Action | null =>
  playWith(v, (wild) => search({ ...v, wild }, TRIES[level], rng));
