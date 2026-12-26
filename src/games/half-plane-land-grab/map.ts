/**
 * The map and everything measured on it, in whole numbers. Points are numbered row by row from the bottom left, and
 * land belongs to groups (a team, or one player on their own), also by number. Used by the rules, bots and screens.
 */
import { gcdInt, satisfiesAll, type Direction, type HalfPlane } from "../../core/math";

export type Point = readonly [x: number, y: number];

export const FREE = -1;
export const MAX_VALUE = 7;
export const BOOM = 2;
export const MAX_STEP = 6;
export const VERTICAL: Direction = { rise: 1, run: 0 };

/** A claim: which owned point it reaches out from, and one or two fences. */
export interface Claim {
  anchor: Point;
  planes: HalfPlane[];
}

export interface ZoneEvent {
  /** `flood`: nothing here can be claimed. `boom`: anything newly owned here gains 2. */
  kind: "flood" | "boom";
  planes: HalfPlane[];
}

export interface Land {
  half: number;
  /** Group number for each point, or FREE. */
  owner: readonly number[];
  value: readonly number[];
}

export const halfFor = (players: number) => Math.max(8, 5 + 2 * Math.ceil(Math.sqrt(players)));
/** The biggest map that fits in one message, with 40 players on it. */
const MOST_HALF = 24;
/** About how much of its reach one claim fences in while there's still plenty of land. */
const SHARE = 0.45;
/** A map with enough land for claims this far-reaching to go on for this many rounds, if that fits. */
export function roomyHalfFor(players: number, rounds: number, reach: number): number {
  const land = players * (9 + rounds * SHARE * discOf(reach).length);
  return Math.max(halfFor(players), Math.min(MOST_HALF, Math.ceil((Math.sqrt(land) - 1) / 2)));
}
/** About how many rounds until most of the land is taken. */
export const roundsOfLand = (players: number, half: number, reach: number) =>
  Math.max(1, Math.round((across(half) ** 2 - 9 * players) / (players * SHARE * discOf(reach).length)));
export const across = (half: number) => 2 * half + 1;
export const indexOf = (half: number, [x, y]: Point) => (y + half) * across(half) + x + half;
export const pointAt = (half: number, i: number): Point => [
  (i % across(half)) - half,
  Math.floor(i / across(half)) - half,
];
export const onMap = (half: number, [x, y]: Point) =>
  Number.isInteger(x) && Number.isInteger(y) && Math.abs(x) <= half && Math.abs(y) <= half;

const discs = new Map<number, Point[]>();
/** Every step (dx, dy) of length at most `reach`, exactly: dx² + dy² ≤ reach². */
export function discOf(reach: number): Point[] {
  let out = discs.get(reach);
  if (!out) {
    out = [];
    for (let y = -reach; y <= reach; y++)
      for (let x = -reach; x <= reach; x++) if (x * x + y * y <= reach * reach) out.push([x, y]);
    discs.set(reach, out);
  }
  return out;
}

export const inReach = (anchor: Point, p: Point, reach: number) =>
  (p[0] - anchor[0]) ** 2 + (p[1] - anchor[1]) ** 2 <= reach * reach;

export const isFlooded = (zone: ZoneEvent | null, p: Point) => zone?.kind === "flood" && satisfiesAll(zone.planes, p);
export const isBooming = (zone: ZoneEvent | null, p: Point) => zone?.kind === "boom" && satisfiesAll(zone.planes, p);

/** What a point will be worth to whoever takes it this round. */
export const worthOf = ({ half, value }: Land, zone: ZoneEvent | null, i: number) =>
  isBooming(zone, pointAt(half, i)) ? Math.min(MAX_VALUE, value[i] + BOOM) : value[i];

/** The free points a claim covers. `flooded` lists the ones it would have had without the flood. */
export function regionOf(land: Land, zone: ZoneEvent | null, claim: Claim, reach: number) {
  const { half, owner } = land;
  const cells: number[] = [];
  const flooded: number[] = [];
  for (const [dx, dy] of discOf(reach)) {
    const p: Point = [claim.anchor[0] + dx, claim.anchor[1] + dy];
    if (!onMap(half, p)) continue;
    const i = indexOf(half, p);
    if (owner[i] !== FREE || !satisfiesAll(claim.planes, p)) continue;
    (isFlooded(zone, p) ? flooded : cells).push(i);
  }
  return { cells, flooded };
}

/** For each point, how many groups could reach it. `except` leaves one group out. */
export function reachCounts({ half, owner }: Land, reaches: readonly number[], except = FREE): Uint8Array {
  const n = across(half);
  const counts = new Uint8Array(n * n);
  const last = new Int16Array(n * n).fill(-1);
  const owned = reaches.map((): number[] => []);
  owner.forEach((g, i) => g !== FREE && g !== except && owned[g]?.push(i));
  owned.forEach((list, g) => {
    const disc = discOf(reaches[g]);
    for (const i of list) {
      const [x, y] = pointAt(half, i);
      for (const [dx, dy] of disc) {
        if (Math.abs(x + dx) > half || Math.abs(y + dy) > half) continue;
        const j = i + dy * n + dx;
        if (owner[j] === FREE && last[j] !== g) {
          last[j] = g;
          counts[j]++;
        }
      }
    }
  });
  return counts;
}

/** Owned points on the edge of a group's land, with free land within reach. */
export function frontierOf({ half, owner }: Land, group: number): Point[] {
  const out: Point[] = [];
  owner.forEach((g, i) => {
    if (g !== group) return;
    const [x, y] = pointAt(half, i);
    const open = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => {
      const p: Point = [x + dx, y + dy];
      return onMap(half, p) && owner[indexOf(half, p)] === FREE;
    }); // prettier-ignore
    if (open) out.push([x, y]);
  });
  return out;
}

/** Land value by group. */
export function scoresOf({ owner, value }: Land, groups: number): number[] {
  const out = Array<number>(groups).fill(0);
  owner.forEach((g, i) => g !== FREE && (out[g] += value[i]));
  return out;
}

// ---------- Slopes ----------

/** Lowest terms, so 2/4 counts as 1/2. */
export function reduced({ rise, run }: Direction): Direction {
  const g = gcdInt(rise, run) || 1;
  return { rise: rise / g + 0, run: run / g };
}
export const isDirection = ({ rise, run }: Direction) =>
  Number.isInteger(rise) &&
  Number.isInteger(run) &&
  (run === 0 ? rise === 1 : run >= 1 && run <= MAX_STEP && Math.abs(rise) <= MAX_STEP);

const same = (a: Direction, b: Direction) => a.rise === b.rise && a.run === b.run;
export const BASIC: Direction[] = [
  { rise: 0, run: 1 },
  VERTICAL,
  { rise: 1, run: 1 },
  { rise: -1, run: 1 },
  { rise: 2, run: 1 },
  { rise: -2, run: 1 },
  { rise: 1, run: 2 },
  { rise: -1, run: 2 },
];
/** Every different slope, once each. */
export const FULL: Direction[] = [VERTICAL];
for (let run = 1; run <= MAX_STEP; run++)
  for (let rise = -MAX_STEP; rise <= MAX_STEP; rise++) if (gcdInt(rise, run) === 1) FULL.push({ rise, run });
export const isBasic = (d: Direction) => BASIC.some((b) => same(b, reduced(d)));

// ---------- Packing, so a whole map and forty claims fit in one small message ----------

const DIGITS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_";
/** Group numbers have a few more, none of which needs escaping in JSON. */
const GROUPS = `${DIGITS}!#$%&()*+,:;=?@[]^{|}~`;
export const MAX_GROUPS = GROUPS.length;
const MIDDLE = 31;
const put = (n: number) => DIGITS[n + MIDDLE];
const get = (text: string, at: number) => DIGITS.indexOf(text[at]) - MIDDLE;

export const packOwners = (owner: readonly number[]) => owner.map((g) => (g === FREE ? "." : GROUPS[g])).join("");
export const unpackOwners = (text: string) => Array.from(text, (c) => (c === "." ? FREE : GROUPS.indexOf(c)));

/** Two values to a character. */
export function packValues(value: readonly number[]): string {
  let out = "";
  for (let i = 0; i < value.length; i += 2) out += DIGITS[value[i] * 8 + (value[i + 1] ?? 0)];
  return out;
}
export function unpackValues(text: string, length: number): number[] {
  const out: number[] = [];
  for (const c of text) out.push(DIGITS.indexOf(c) >> 3, DIGITS.indexOf(c) & 7);
  return out.slice(0, length);
}

export const packPlanes = (planes: readonly HalfPlane[]) =>
  planes
    .map(
      ({ stake: [x, y], dir, side, boundary }) =>
        put(x) + put(y) + put(dir.run) + put(dir.rise) + ((side > 0 ? 2 : 0) + (boundary === "solid" ? 1 : 0)),
    )
    .join("");
export function unpackPlanes(text: string): HalfPlane[] {
  const out: HalfPlane[] = [];
  for (let i = 0; i + 5 <= text.length; i += 5) {
    const flags = Number(text[i + 4]);
    out.push({
      stake: [get(text, i), get(text, i + 1)],
      dir: { run: get(text, i + 2), rise: get(text, i + 3) },
      side: flags & 2 ? 1 : -1,
      boundary: flags & 1 ? "solid" : "dashed",
    });
  }
  return out;
}

/** Whose claim it is (a seat number), then the anchor, then the fences. */
export const packClaim = (seat: number, { anchor: [x, y], planes }: Claim) =>
  DIGITS[Math.floor(seat / 64)] + DIGITS[seat % 64] + put(x) + put(y) + packPlanes(planes);
export const unpackClaim = (text: string): Claim & { seat: number } => ({
  seat: DIGITS.indexOf(text[0]) * 64 + DIGITS.indexOf(text[1]),
  anchor: [get(text, 2), get(text, 3)],
  planes: unpackPlanes(text.slice(4)),
});
