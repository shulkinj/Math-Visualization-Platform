/** What lines do to hidden vaults. Pure, and whole numbers only, so "on the line" is exact. */
import { cross, gcdInt, isOnLine, pick, relate, type Direction } from "../../../core/math";
import type { WrittenLine } from "../bonus";
import { directionTo, type Point } from "../board";
import { drifted, driftOf, effectiveLine, type PlacedLine, type StormEntry } from "./events";
import { hitChests, type FloatingChest } from "./treasure";

export const START_COINS = 10;
export const RESPAWN_COINS = 4;
/** Coins a vault gives up each time it is hit. */
export const LOOT = 2;
export const VAULTS = 2;
export const MOVE_COST = 2;
export const SHIELD_COST = 1;
/** Bases are at least this far apart if there's room, counting the longer of across and up. */
export const BASE_GAP = 4;

export interface PlanLine extends WrittenLine {
  kind: "fire" | "scan";
}

export interface Fighter {
  id: string;
  teamId?: string;
  base: Point;
  coins: number;
  vaults: Point[];
}

/** Players who shoot as one, and never hurt each other. */
export const groupOf = (p: { id: string; teamId?: string }): string => p.teamId ?? p.id;

/** Move one vault. Private. */
export interface Move {
  /** Which of their own vaults, 0 or 1. */
  vault: number;
  dx: number;
  dy: number;
}

export const ABSORBED = 2;
export const REFLECTED = 3;
/**
 * How a fired line did against one vault: whose it was, the coins this shooter got (or lost, if below 0), and what
 * became of it: 0 for a clean hit, 1 burned, 2 absorbed by a parallel shield, 3 reflected by a perpendicular one.
 */
export type Hit = [owner: string, coins: number, how: 0 | 1 | 2 | 3];

/** One line of a player's private log. */
export type LogEntry =
  | [volley: number, kind: "fire", rise: number, run: number, hits: Hit[], wrote?: 1]
  /**
   * How many rival vaults were on the line, and then above and below it (left and right of a vertical one) where it
   * landed. Without the sides, `found` is only 1 for yes or 0 for no.
   */
  | [volley: number, kind: "scan", rise: number, run: number, found: number, sides?: Sides];
export type Sides = [above: number, below: number];

/** What the owner of a vault learns when it is hit: every line through it, and what it cost. */
export interface Killcam {
  /** Which of their own vaults, 0 or 1. */
  vault: number;
  lost: number;
  burned: boolean;
  /** Coins that reflected shots paid the owner. */
  won?: number;
  /** As the shooters chose them, before any storm. `stopped` is ABSORBED or REFLECTED if the shield met it. */
  lines: { by: string; from: Point; rise: number; run: number; stopped?: 2 | 3 }[];
}

export interface VolleyResult {
  /** Fired lines only, by shooter. The number of vaults each hit is all the class is told. */
  fired: Record<string, [rise: number, run: number, vaultsHit: number][]>;
  log: Record<string, LogEntry[]>;
  killcams: Record<string, Killcam[]>;
  coins: Record<string, number>;
  /** Where everyone's vaults ended up. */
  vaults: Record<string, Point[]>;
  /** Totals, which are all the class is told. */
  moved: number;
  absorbed: number;
  reflected: number;
  /** Floating chests that were hit. */
  claims: ReturnType<typeof hitChests>;
}

/** Count points above, on and below a line. For a vertical line, above means left and below means right. */
export function countSides(line: PlacedLine, points: Point[]): { on: number; sides: Sides } {
  const v = points.map((p) => Math.sign(cross(line, { run: p[0] - line.from[0], rise: p[1] - line.from[1] })));
  const n = (s: number) => v.filter((x) => x === s).length;
  return { on: n(0), sides: [n(1), n(-1)] };
}

/** 2/4 and 1/2 are the same line, and so are 0/5 and 0/1. */
export function lowestTerms({ rise, run }: Direction): Direction {
  const g = gcdInt(rise, run);
  return { rise: rise / g + 0, run: run / g };
}

/**
 * Can writing this line's equation earn a coin? Only a line you haven't used before, because the game shows you
 * the equation once you have. And only a fired one: coins are public, so a coin for a scan would give the scan away.
 */
export const canEarn = (log: LogEntry[], line: PlanLine): boolean =>
  line.kind === "fire" && !log.some((e) => e[2] * line.run === line.rise * e[3]);

export const sameLine = (a: PlanLine, b: PlanLine): boolean => a.kind === b.kind && a.rise * b.run === b.rise * a.run;

/** Share a group's coins evenly among the members who hit. What's left over goes to the lowest player id. */
export function creditGroup(coins: number, members: string[]): Record<string, number> {
  const ids = [...new Set(members)].sort((a, b) => (a < b ? -1 : 1));
  const each = Math.floor(coins / ids.length);
  return Object.fromEntries(ids.map((id, i) => [id, each + (i === 0 ? coins - each * ids.length : 0)]));
}

/** What else happens in a volley besides lines. */
export interface Orders {
  moves?: Record<string, Move>;
  shields?: Record<string, Direction>;
  storm?: StormEntry | null;
  /** How far the board goes, for vaults that drift. */
  size?: number;
  /** Do scans count the vaults on each side? */
  sides?: boolean;
  chests?: FloatingChest[];
}

/**
 * One volley, in the order students are told (`ORDER` in events.ts). Everyone's lines land at once: coins won this
 * volley can't be stolen until the next one, so the order of the players makes no difference. Someone who can't
 * pay for everything pays for their first vault first, then the second, then for shots that were reflected.
 */
export function resolveVolley(
  volley: number,
  before: Fighter[],
  plans: Record<string, PlanLine[]>,
  { moves = {}, shields = {}, storm = null, size = Infinity, sides = false, chests = [] }: Orders = {},
): VolleyResult {
  // 1 and 2: vaults move, then drift.
  const bases = before.map((f) => f.base);
  const fighters = before.map((f) => ({
    ...f,
    vaults: f.vaults.map((v, i) => {
      const m = moves[f.id];
      return drifted(m?.vault === i ? [v[0] + m.dx, v[1] + m.dy] : v, driftOf(storm), size, bases);
    }),
  }));
  const result: VolleyResult = {
    fired: {},
    log: {},
    killcams: {},
    coins: {},
    vaults: Object.fromEntries(fighters.map((f) => [f.id, f.vaults])),
    moved: before.filter((f) => moves[f.id]).length,
    absorbed: 0,
    reflected: 0,
    claims: [],
  };
  const gains: Record<string, number> = {};
  const shots: { shooter: Fighter; line: PlanLine; path: Direction & { from: Point }; hits: Hit[] }[] = [];

  // 4: storms bend lines. Shields (3) are compared with the bent line below.
  for (const f of fighters) {
    result.coins[f.id] = f.coins;
    gains[f.id] = 0;
    result.log[f.id] = [];
    for (const line of plans[f.id] ?? []) {
      const { kind, rise, run } = line;
      const path = effectiveLine(storm, f.base, line);
      if (kind === "fire") {
        const hits: Hit[] = [];
        shots.push({ shooter: f, line, path, hits });
        result.log[f.id].push([volley, kind, rise, run, hits]);
      } else {
        const rivals = fighters.flatMap((o) => (groupOf(o) === groupOf(f) ? [] : o.vaults));
        const count = countSides(path, rivals);
        result.log[f.id].push(
          sides ? [volley, kind, rise, run, count.on, count.sides] : [volley, kind, rise, run, count.on ? 1 : 0],
        );
      }
    }
  }

  // 5: every shot lands.
  for (const owner of fighters) {
    const shield = shields[owner.id];
    const guard = (s: (typeof shots)[number]) => (shield ? relate(shield, s.path) : null);
    owner.vaults.forEach((at, vault) => {
      const hitters = shots.filter((s) => groupOf(s.shooter) !== groupOf(owner) && isOnLine(s.path.from, s.path, at));
      if (!hitters.length) return;
      // A shot the shield stopped takes nothing, and doesn't spoil anyone else's.
      const through = hitters.filter((s) => !guard(s));
      const lost = through.length ? Math.min(LOOT, result.coins[owner.id]) : 0;
      result.coins[owner.id] -= lost;
      const burned = new Set(through.map((s) => groupOf(s.shooter))).size > 1;
      const credit = through.length
        ? creditGroup(
            burned ? 0 : lost,
            through.map((s) => s.shooter.id),
          )
        : {};
      for (const id of Object.keys(credit)) gains[id] += credit[id];
      for (const s of hitters) {
        const g = guard(s);
        s.hits.push(
          g ? [owner.id, 0, g === "parallel" ? ABSORBED : REFLECTED] : [owner.id, credit[s.shooter.id], burned ? 1 : 0],
        );
      }
      (result.killcams[owner.id] ??= []).push({
        vault,
        lost,
        burned,
        lines: hitters.map((s) => {
          const g = guard(s);
          return {
            by: s.shooter.id,
            from: s.shooter.base,
            rise: s.line.rise,
            run: s.line.run,
            ...(g && { stopped: g === "parallel" ? ABSORBED : REFLECTED }),
          };
        }),
      });
    });
  }

  // A reflected shot costs its shooter once for each owner, even if it hit both of their vaults.
  for (const { shooter, hits } of shots) {
    const owners = [...new Set(hits.filter((h) => h[2] >= ABSORBED).map((h) => h[0]))].sort((a, b) => (a < b ? -1 : 1));
    for (const id of owners) {
      const first = hits.findIndex((h) => h[0] === id);
      if (hits[first][2] === ABSORBED) {
        result.absorbed++;
        continue;
      }
      result.reflected++;
      const paid = Math.min(LOOT, result.coins[shooter.id]);
      if (!paid) continue;
      result.coins[shooter.id] -= paid;
      gains[id] += paid;
      hits[first] = [id, -paid, REFLECTED];
      const cam = result.killcams[id][0];
      cam.won = (cam.won ?? 0) + paid;
    }
  }

  // Treasure doesn't care about shields.
  result.claims = hitChests(
    chests,
    shots.map((s) => ({ id: s.shooter.id, group: groupOf(s.shooter), path: s.path })),
  );
  for (const { chest, by, sunk } of result.claims)
    if (!sunk) for (const [id, n] of Object.entries(creditGroup(chest.value, by))) gains[id] += n;

  // 6: coins settle.
  for (const id of Object.keys(gains)) result.coins[id] += gains[id];
  for (const { shooter, line, hits } of shots)
    (result.fired[shooter.id] ??= []).push([line.rise, line.run, hits.length]);
  return result;
}

// ---------- Places on the board ----------

const same = (a: Point, b: Point) => a[0] === b[0] && a[1] === b[1];
const apart = (a: Point, b: Point) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]));

function grid(size: number): Point[] {
  const out: Point[] = [];
  for (let x = -size; x <= size; x++) for (let y = -size; y <= size; y++) out.push([x, y]);
  return out;
}

/** A place for a new base: well away from the others, not on a vault, and not where anyone has fired from before. */
export function placeBase(rng: () => number, size: number, bases: Point[], avoid: Point[]): Point {
  const open = grid(size - 1).filter((p) => ![...bases, ...avoid].some((a) => same(a, p)));
  const gap = (p: Point) => Math.min(...bases.map((b) => apart(b, p)));
  const free = open.filter((p) => gap(p) >= BASE_GAP);
  // A big group can fill a small board. Then take the roomiest place left.
  const widest = Math.max(...open.map(gap));
  return pick(rng, free.length ? free : open.filter((p) => gap(p) === widest));
}

/** Can a line from at least one rival's base go through this point? With no rivals left, anywhere will do. */
export const inReach = (p: Point, rivals: Point[]): boolean =>
  rivals.length === 0 || rivals.some((b) => directionTo(b, p) !== null);

/** May these be someone's vaults? Up to two different points on the board, not on a base, that a rival could hit. */
export const canHide = (vaults: Point[], bases: Point[], rivals: Point[], size: number): boolean =>
  vaults.length <= VAULTS &&
  vaults.every(
    (v, i) =>
      v.every((c) => Number.isInteger(c) && Math.abs(c) <= size) &&
      !bases.some((b) => same(b, v)) &&
      !vaults.slice(0, i).some((u) => same(u, v)) &&
      inReach(v, rivals),
  );

/** What a plan costs. */
export const energyFor = (lines: number, move?: unknown, shield?: unknown): number =>
  lines + (move ? MOVE_COST : 0) + (shield ? SHIELD_COST : 0);

/** Can this vault move there? The same places as when hiding, within range. The other vault may be anywhere. */
export function canMove(
  vaults: Point[],
  m: Move,
  range: number,
  bases: Point[],
  rivals: Point[],
  size: number,
): boolean {
  const from = vaults[m.vault];
  if (!from || (m.dx === 0 && m.dy === 0) || Math.abs(m.dx) > range || Math.abs(m.dy) > range) return false;
  const to: Point = [from[0] + m.dx, from[1] + m.dy];
  return canHide([to], bases, rivals, size) && !vaults.some((v, i) => i !== m.vault && same(v, to));
}

/** Fill in missing vaults. */
export function autoHide(rng: () => number, vaults: Point[], bases: Point[], rivals: Point[], size: number): Point[] {
  const out = [...vaults];
  while (out.length < VAULTS) {
    out.push(
      pick(
        rng,
        grid(size).filter((p) => canHide([p], bases, rivals, size) && !out.some((q) => same(p, q))),
      ),
    );
  }
  return out;
}
