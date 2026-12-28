/**
 * Bots for practice, for the simulator, and for a class with one student. Each is a function of the board everyone in
 * its pod can see and some seeded chance, so it knows no more than a student would. None ever chooses to fall.
 */
import { mulberry32, pick } from "../../core/math";
import { type Block, type BoardMap, type Cell, footprint, type Move, overlaps, roll, safeRolls, sizeOf } from "./board";
import type { Trace } from "./pod";
import { distances, placeId } from "./solve";

export const SKILLS = ["novice", "average", "sharp"] as const;
export type Skill = (typeof SKILLS)[number];

/** How often each rolls anywhere safe instead of toward its goal. */
const STRAYS: Record<Skill, number> = { novice: 0.3, average: 0.1, sharp: 0 };

/** Skills go round the seats, so any few bots are a mix. */
export const skillOf = (seat: number, seed: number): Skill =>
  SKILLS[(seat + Math.floor(mulberry32(seed)() * 3)) % SKILLS.length];

/** What a bot looks at: all public in its pod. */
export interface BotSight {
  map: BoardMap;
  /** Where every block is, by slot. */
  blocks: readonly (Block | null)[];
  last: Pick<Trace, "steps"> | null;
}

const near = (a: Cell, b: Cell) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y) <= 1;

/** Null if it's off the board and has nothing to choose. */
export function chooseMove(
  { map, blocks, last }: BotSight,
  slot: number,
  skill: Skill,
  rng: () => number,
): Move | null {
  const at = blocks[slot];
  if (!at) return null;
  const safe = safeRolls(map, at);
  if (!safe.length) return "wait";
  if (rng() < STRAYS[skill]) return pick(rng, safe);

  const { width } = sizeOf(map);
  let extra: ((b: Block) => number) | undefined;
  if (skill === "sharp") {
    // Places beside other blocks cost more, and so does the one it just bounced off, so it finds a way around.
    const others = blocks.flatMap((b, i) => (b && i !== slot ? footprint(b) : []));
    const mine = last?.steps.find((s) => s.slot === slot);
    const refused = mine?.end === "bounced" && mine.roll && mine.from ? roll(mine.from, mine.roll) : null;
    extra = (b) =>
      (footprint(b).some((c) => others.some((o) => near(c, o))) ? 1 : 0) + (refused && overlaps(b, refused) ? 2 : 0);
  }
  const far = distances(map, map.slots[slot].goal, extra);
  const cost = (b: Block) => (far.get(placeId(b, width)) ?? Infinity) + (extra?.(b) ?? 0);
  const best = Math.min(...safe.map((d) => cost(roll(at, d))));
  return pick(rng, safe.filter((d) => cost(roll(at, d)) === best)); // prettier-ignore
}

/** How long a practice bot takes to choose. Never at once, and a good one isn't always first. */
export function thinkMs(skill: Skill, rng: () => number): number {
  const slow = { novice: 1.15, average: 1, sharp: 0.9 }[skill];
  return Math.round(slow * (1200 + 2400 * (rng() + rng())));
}
