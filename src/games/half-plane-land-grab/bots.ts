/**
 * Practice bots and the simulator's bots. Each is a function of its own player view and some seeded chance, so it knows
 * no more than a student in its seat: the map, everyone's reach, the zone, and its teammates' locked claims. It guesses
 * what rivals will do from how much land they could reach, never from what they've chosen.
 */
import { fastPlane, pick, shuffle, streamFor, type HalfPlane } from "../../core/math";
import {
  BASIC,
  discOf,
  FREE,
  frontierOf,
  FULL,
  indexOf,
  isFlooded,
  onMap,
  pointAt,
  reachCounts,
  regionOf,
  worthOf,
  type Claim,
  type Land,
  type Point,
  type ZoneEvent,
} from "./map";
import { readClaim, readLand, readZone } from "./read";
import type { Action } from "./rules";
import type { PlayerView } from "./views";

export const SKILLS = ["novice", "average", "sharp"] as const;
export type Skill = (typeof SKILLS)[number];

/** What makes two bots of the same skill different. */
export interface Style {
  /** How much it minds a fight, from 0 to 1. */
  wary: number;
  /** How much more it wants gems than plain land, from 0 to 1. */
  gems: number;
}

export interface Bot extends Style {
  skill: Skill;
  rng: () => number;
}

/** The bot in this seat. Skills go round, so any few bots are a mix. */
export function botOf(seat: number, seed: number): Style & { skill: Skill } {
  const rng = streamFor(`style:${seat}`, seed);
  const offset = Math.floor(streamFor("skills", seed)() * 3);
  return { skill: SKILLS[(seat + offset) % 3], wary: rng(), gems: rng() };
}

/** How long before a practice bot locks in, on the game's clock. Never at once, and sharp ones aren't always first. */
export function thinkMs(skill: Skill = "average", claimMs: number, rng: () => number): number {
  const slow = { novice: 0.9, average: 1, sharp: 1.1 }[skill];
  // Two numbers added together, so most bots are near the middle and a few are quick or slow.
  const spread = (rng() + rng()) / 2;
  return Math.round(Math.min(claimMs * 0.8, slow * (5000 + spread * 24_000)));
}

/** How many claims each skill tries out in its head. */
const TRIES: Record<Skill, number> = { novice: 20, average: 300, sharp: 1500 };
const ANCHORS: Record<Skill, number> = { novice: 6, average: 14, sharp: 24 };
/** How often a novice forgets to read the zone. */
const MISREADS = 0.3;

/** The free points around one anchor, and what each is worth to this bot. */
interface Around {
  points: Point[];
  xs: Int8Array;
  ys: Int8Array;
  worth: Float64Array;
  /** Each point's row in the table of chances. */
  rows: Int16Array;
}

export function playBot(v: PlayerView, bot: Bot): Action | null {
  if (v.phase !== "plan" || !v.playing || v.locked) return null;
  return { type: "lock", round: v.round, claim: choose(v, bot) };
}

/** For the platform, which passes only the view. The seat decides what sort of bot it is. */
export const botAction = (v: PlayerView, rng: () => number): Action | null => playBot(v, { ...botOf(v.seat, 0), rng });

/** How many claims a sharp bot imagines for each rival nearby, and how many random fences it takes to find each. */
const IMAGINED = 8;
const LOOKS = 14;

/** How likely it is to win each point, if it covers it with a claim of each size. */
interface Chances {
  /** The point's row, or 0 for points nobody else can reach. */
  row: Int16Array;
  /** Rows of `width` chances, one for each size. */
  table: Float64Array;
  width: number;
}

const randomFence = (rng: () => number, points: readonly Point[], v: PlayerView): HalfPlane => ({
  stake: pick(rng, points),
  dir: pick(rng, v.slopes === "full" ? FULL : BASIC),
  side: rng() < 0.5 ? 1 : -1,
  boundary: v.dashed && rng() < 0.5 ? "dashed" : "solid",
});

/**
 * Puts itself in each rival's place: with the public map, zone and reach, what might they go for? A point is won
 * unless some rival covers it with a claim that's no bigger.
 */
function foresee(v: PlayerView, land: Land, zone: ZoneEvent | null, rng: () => number): Chances {
  const { half, owner } = land;
  const width = discOf(9).length + 1;
  const row = new Int16Array(owner.length);
  const ours = reachCounts(land, v.groups.map((g, i) => (i === v.group ? g[2] : 0))); // prettier-ignore
  let rows = 1;
  owner.forEach((g, i) => {
    if (g === FREE && ours[i]) row[i] = rows++;
  });
  const table = new Float64Array(rows * width).fill(1);
  const loses = new Float64Array(rows * width);
  v.groups.forEach(([, , reach], g) => {
    const from = g === v.group ? [] : frontierOf(land, g).filter((p) => nearOurs(p, reach));
    if (!from.length) return;
    loses.fill(0);
    const members = v.roster.filter((r) => r[1] === g).length;
    const anchors = shuffle(rng, from).slice(0, 5);
    const views = anchors.map((at) => {
      const { cells } = regionOf(land, zone, { anchor: at, planes: [] }, reach);
      return { cells, points: cells.map((i) => pointAt(half, i)), worth: cells.map((i) => worthOf(land, zone, i)) };
    });
    for (let k = 0; k < IMAGINED; k++) {
      let best: { sum: number; cells: number[] } = { sum: 0, cells: [] };
      for (let look = 0; look < LOOKS; look++) {
        const { cells, points, worth } = pick(rng, views);
        if (!cells.length) continue;
        const { a, b, c, least } = fastPlane(randomFence(rng, points, v));
        const inside: number[] = [];
        let sum = 0;
        points.forEach(([x, y], i) => {
          if (a * x + b * y + c < least) return;
          inside.push(cells[i]);
          sum += worth[i];
        });
        if (sum > best.sum) best = { sum, cells: inside };
      }
      for (const i of best.cells)
        if (row[i])
          for (let size = best.cells.length; size < width; size++) loses[row[i] * width + size] += 1 / IMAGINED;
    }
    for (let i = 0; i < table.length; i++) if (loses[i]) table[i] *= (1 - Math.min(0.97, loses[i])) ** members;
  });
  return { row, table, width };

  function nearOurs([x, y]: Point, reach: number): boolean {
    return discOf(reach).some(([dx, dy]) => {
      const p: Point = [x + dx, y + dy];
      return onMap(half, p) && row[indexOf(half, p)] > 0;
    });
  }
}

function choose(v: PlayerView, bot: Bot): Claim {
  const { skill, rng } = bot;
  const land = readLand(v);
  const read = readZone(v.zone);
  const zone: ZoneEvent | null = skill === "novice" && rng() < MISREADS ? null : read;
  const reach = v.groups[v.group][2];
  const [, , hx, hy] = v.roster[v.seat];
  const home: Point = [hx ?? 0, hy ?? 0];

  const edge = frontierOf(land, v.group);
  const mine = edge.length ? edge : land.owner.flatMap((g, i) => (g === v.group ? [pointAt(land.half, i)] : []));
  const chances = skill === "sharp" ? foresee(v, land, zone, rng) : null;
  /** How many others could reach each point: as much as an average bot thinks about rivals. */
  const crowd = skill === "average" ? reachCounts(land, v.groups.map((g) => g[2]), v.group) : null; // prettier-ignore
  // Land a teammate has already fenced is as good as ours.
  const covered = new Set(v.mates.flatMap((m) => regionOf(land, read, readClaim(v, m), reach).cells));
  const look = (anchor: Point): Around => {
    const points: Point[] = [];
    const worth: number[] = [];
    const rows: number[] = [];
    for (const [dx, dy] of discOf(reach)) {
      const p: Point = [anchor[0] + dx, anchor[1] + dy];
      if (!onMap(land.half, p)) continue;
      const i = indexOf(land.half, p);
      if (land.owner[i] !== FREE || isFlooded(zone, p)) continue;
      const value = worthOf(land, zone, i);
      points.push(p);
      const liked = value + (skill === "average" && value > 1 ? 0.5 * bot.gems : 0);
      worth.push(covered.has(i) ? 0 : liked * (0.95 - 0.15 * bot.wary) ** (crowd?.[i] ?? 0));
      rows.push(chances?.row[i] ?? 0);
    }
    return {
      points,
      xs: Int8Array.from(points, (p) => p[0]),
      ys: Int8Array.from(points, (p) => p[1]),
      worth: Float64Array.from(worth),
      rows: Int16Array.from(rows),
    };
  };
  const anchors = shuffle(rng, mine).slice(0, ANCHORS[skill]);
  const spots = anchors.map((at) => ({ at, around: look(at) })).filter((s) => s.around.points.length);
  const slopes = v.slopes === "full" ? FULL : BASIC;
  if (!spots.length)
    return { anchor: mine[0] ?? home, planes: [{ stake: mine[0] ?? home, dir: BASIC[2], side: 1, boundary: "solid" }] };

  const inside = new Int16Array(discOf(reach).length);
  /** What a claim should bring in. A sharp bot knows that a small claim keeps what a big one loses. */
  const judge = ({ xs, ys, worth, rows }: Around, planes: readonly HalfPlane[]): number => {
    const one = fastPlane(planes[0]);
    const two = planes[1] && fastPlane(planes[1]);
    let size = 0;
    for (let i = 0; i < xs.length; i++) {
      if (one.a * xs[i] + one.b * ys[i] + one.c < one.least) continue;
      if (two && two.a * xs[i] + two.b * ys[i] + two.c < two.least) continue;
      inside[size++] = i;
    }
    let sum = 0;
    for (let k = 0; k < size; k++) {
      const i = inside[k];
      sum += chances ? worth[i] * chances.table[rows[i] * chances.width + size] : worth[i];
    }
    return sum;
  };
  const fence = (around: Around) => randomFence(rng, around.points, v);

  type Option = { spot: (typeof spots)[number]; planes: HalfPlane[]; score: number };
  let top: Option[] = [];
  const consider = (spot: Option["spot"], planes: HalfPlane[]): Option => {
    const option = { spot, planes, score: judge(spot.around, planes) };
    if (top.length < 4 || option.score > top.at(-1)!.score)
      top = [...top, option].sort((a, b) => b.score - a.score).slice(0, 4);
    return option;
  };
  for (let i = 0; i < TRIES[skill]; i++) {
    const spot = pick(rng, spots);
    const second = v.wedge && rng() < (skill === "novice" ? 0.2 : 0.5);
    consider(spot, [fence(spot.around), ...(second ? [fence(spot.around)] : [])]);
  }
  // A novice often goes with its first idea that looks big.
  if (skill === "novice" && rng() < 0.3) return toClaim(top.at(-1)!);
  if (skill !== "sharp") return toClaim(top[0]);

  // Nudge the best few until nothing small makes them better.
  for (const start of [...top]) {
    let best = start;
    for (let step = 0; step < 12; step++) {
      const before = best;
      for (const planes of nudges(before.planes, v, slopes)) {
        if (planes.some((h) => !onMap(land.half, h.stake))) continue;
        const next = consider(before.spot, planes);
        if (next.score > best.score + 1e-9) best = next;
      }
      if (best === before) break;
    }
  }
  return toClaim(top[0]);
}

const toClaim = ({ spot, planes }: { spot: { at: Point }; planes: HalfPlane[] }): Claim => ({
  anchor: spot.at,
  planes,
});

/** Every claim that's one small change away. */
function* nudges(planes: HalfPlane[], v: PlayerView, slopes: typeof FULL): Generator<HalfPlane[]> {
  for (let k = 0; k < planes.length; k++) {
    const h = planes[k];
    const swap = (changes: Partial<HalfPlane>) => planes.map((o, i) => (i === k ? { ...o, ...changes } : o));
    const [x, y] = h.stake;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) yield swap({ stake: [x + dx, y + dy] }); // prettier-ignore
    if (v.dashed) yield swap({ boundary: h.boundary === "solid" ? "dashed" : "solid" });
    for (const dir of slopes) if (dir !== h.dir) yield swap({ dir });
  }
}

/** Did this claim count on land that's under water? For the simulator's report. */
export const misread = (land: Land, zone: ZoneEvent | null, claim: Claim, reach: number): boolean => {
  if (zone?.kind !== "flood") return false;
  const { cells, flooded } = regionOf(land, zone, claim, reach);
  return flooded.length > cells.length;
};
