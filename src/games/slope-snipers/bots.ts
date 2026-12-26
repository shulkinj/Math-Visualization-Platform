/**
 * Bots for playing alone. They think the way we hope students will: count the targets on a line, guess what rivals
 * want, and look where clue lines cross. Everything they use is in their own player view.
 */
import { cross, isOnLine, pick, type Direction } from "../../core/math";
import type { BotLevel } from "../../multiplayer/game";
import { DIRECTIONS, directionTo, isAllowed, type Point, type Target } from "./board";
import { coefficientsOf, type WrittenLine } from "./bonus";
import { COMBO, type Action as ClassicAction, type PlayerView as ClassicView } from "./classic";
import { clueLine, driftOf, effectiveLine, stormAt, type PlacedLine } from "./fleet/events";
import { basePoints, type Action as FleetAction, type Own, type PlayerView as FleetView } from "./fleet/game";
import {
  canEarn,
  canHide,
  canMove,
  groupOf,
  inReach,
  LOOT,
  MOVE_COST,
  sameLine,
  SHIELD_COST,
  VAULTS,
  type Move,
  type PlanLine,
  type Sides,
} from "./fleet/rules";
import { sidesReaching } from "./fleet/treasure";

export interface Bot {
  me: string;
  level: BotLevel;
  rng: () => number;
}

/** How often a bot writes the equation for the bonus. */
const WRITES: Record<BotLevel, number> = { easy: 0.2, medium: 0.5, hard: 0.85 };

const written = <T extends Direction>(line: T, base: Point, { level, rng }: Bot): T & WrittenLine =>
  rng() < WRITES[level] ? { ...line, eq: coefficientsOf(base, line) } : line;

// ---------- Classic ----------

const targetsOn = (base: Point, d: Direction, targets: Target[]) =>
  targets.flatMap((t, i) => (isOnLine(base, d, t.at) ? [i] : []));

const worth = (hit: number[], targets: Target[]) =>
  hit.reduce((n, i) => n + targets[i].value, 0) + (hit.length >= COMBO.hits ? COMBO.bonus : 0);

/** How many ways the rivals might aim that hard imagines before choosing. */
const IMAGINED = 40;

/**
 * Easy takes any line that hits something. Medium counts points, as if nobody else were there. Hard pictures rivals
 * who count points too, and takes the line that pays best against them on average.
 */
export function playClassic(v: ClassicView, bot: Bot): ClassicAction | null {
  if (!v.mine) return null;
  const { me, level, rng } = bot;
  const { round, targets } = v;
  const player = v.players.find((p) => p.id === me);
  if (v.phase === "brief" || v.phase === "replay") return player?.done ? null : { type: "ready", round };
  if (v.phase !== "aim" || v.mine.locked || !player?.base) return null;
  const base = player.base;
  const linesFrom = (from: Point) =>
    DIRECTIONS.map((d) => ({ d, hit: targetsOn(from, d, targets) })).filter((l) => l.hit.length > 0);
  const greedy = (lines: ReturnType<typeof linesFrom>) => best(lines, (l) => worth(l.hit, targets) * jitter(rng));

  const lines = linesFrom(base);
  let choice: Direction;
  if (!lines.length) choice = pick(rng, DIRECTIONS);
  else if (level === "easy") choice = pick(rng, rng() < 0.8 ? lines : DIRECTIONS.map((d) => ({ d }))).d;
  else if (level === "medium") choice = rng() < 0.2 ? pick(rng, lines).d : greedy(lines).d;
  else {
    const rivals = v.players.flatMap((p) => (p.id !== me && p.base ? [linesFrom(p.base)] : [])).filter((l) => l.length);
    const taken = Array.from({ length: IMAGINED }, () => new Set(rivals.flatMap((l) => greedy(l).hit)));
    const pays = (hit: number[]) =>
      taken.reduce((sum, t) => {
        const won = hit.filter((i) => !t.has(i));
        return sum + worth(won, targets);
      }, 0);
    choice = best(lines, (l) => pays(l.hit)).d;
  }
  const { rise, run } = choice;
  return { type: "lock", round, ...(v.bonus ? written({ rise, run }, base, bot) : { rise, run }) };
}

/** Nobody plays perfectly, and two bots shouldn't always agree. */
const jitter = (rng: () => number, spread = 0.8) => 1 + (rng() - 0.5) * spread;

function best<T>(list: T[], score: (x: T) => number): T {
  let top = list[0];
  let high = -Infinity;
  for (const x of list) {
    const s = score(x);
    if (s > high) [top, high] = [x, s];
  }
  return top;
}

// ---------- Fleet ----------

/** How often a bot protects a vault that was hit last volley. */
const DEFENDS: Record<BotLevel, number> = { easy: 0.15, medium: 0.5, hard: 0.85 };

export function playFleet(v: FleetView, bot: Bot): FleetAction | null {
  const { mine, round } = v;
  const player = v.players.find((p) => p.id === bot.me);
  if (v.phase === "brief" || v.phase === "report" || v.phase === "reveal")
    return player && !player.done && (player.base || v.phase === "brief") ? { type: "ready", round } : null;
  if (!mine || mine.done || !player?.base) return null;
  if (mine.hiding) return { type: "hide", round, vaults: hide(v, mine, bot), lock: true };
  if (v.phase !== "plan") return null;
  const guard = defend(v, mine, player.base, bot);
  const energy = v.energy - (guard.move ? MOVE_COST : 0) - (guard.shield ? SHIELD_COST : 0);
  return { type: "plan", round, plan: aim(v, mine, player.base, energy, bot), ...guard, lock: true };
}

/** Easy and medium hide anywhere. Hard looks for spots that few rivals can hit, on different lines. */
function hide(v: FleetView, mine: Own, { level, rng }: Bot): Point[] {
  const bases = basePoints(v);
  const rivals = mine.rivals ?? [];
  const spots: Point[] = [];
  for (let x = -v.size; x <= v.size; x++)
    for (let y = -v.size; y <= v.size; y++) if (canHide([[x, y]], bases, rivals, v.size)) spots.push([x, y]);
  const vaults: Point[] = [];
  while (vaults.length < VAULTS) {
    const open = spots.filter((p) => !vaults.some((q) => String(p) === String(q)));
    const some = level === "hard" ? Array.from({ length: 12 }, () => pick(rng, open)) : [pick(rng, open)];
    vaults.push(best(some, (p) => -rivals.filter((r) => inReach(p, [r])).length));
  }
  return vaults;
}

/** If last volley's public lines went through one of my vaults, the same shot may well come again. */
function defend(v: FleetView, mine: Own, base: Point, { level, rng }: Bot): { move?: Move; shield?: Direction } {
  const threats = v.scorch
    .filter((s) => String(s.from) !== String(base))
    .flatMap((s) =>
      s.shots
        .filter((x) => x[0] === v.round - 1 && x[3] > 0)
        .map(([volley, rise, run]) => ({
          from: s.from,
          d: { rise, run },
          line: clueLine(v, volley, s.from, { rise, run }),
        })),
    )
    .filter((t) => mine.vaults.some((p) => isOnLine(t.line.from, t.line, p)));
  if (!threats.length || rng() > DEFENDS[level]) return {};
  const threat = pick(rng, threats);
  if (v.energy >= MOVE_COST && rng() < 0.4) {
    const vault = mine.vaults.findIndex((p) => isOnLine(threat.line.from, threat.line, p));
    const by = () => Math.floor(rng() * (2 * v.moveRange + 1)) - v.moveRange;
    for (let i = 0; i < 40; i++) {
      const move = { vault, dx: by(), dy: by() };
      const to: Point = [mine.vaults[vault][0] + move.dx, mine.vaults[vault][1] + move.dy];
      if (threats.some((t) => isOnLine(t.line.from, t.line, to))) continue;
      if (canMove(mine.vaults, move, v.moveRange, basePoints(v), mine.rivals ?? [], v.size)) return { move };
    }
  }
  if (v.energy < SHIELD_COST) return {};
  const { rise, run } = effectiveLine(stormAt(v.storms, v.round), threat.from, threat.d);
  // Perpendicular wins coins, and parallel only saves them.
  const across = run === 0 ? { rise: 0, run: 1 } : rise === 0 ? { rise: 1, run: 0 } : rise > 0 ? { rise: -run, run: rise } : { rise: run, run: -rise }; // prettier-ignore
  return { shield: level !== "easy" && isAllowed(across) ? across : { rise, run } };
}

/** Lines that found something, and lines that found nothing, where they are now. */
function clues(v: FleetView, mine: Own, base: Point, level: BotLevel) {
  const found: PlacedLine[] = [];
  const empty: PlacedLine[] = [];
  const counts: { line: PlacedLine; on: number; sides: Sides }[] = [];
  const since = (id: string) => v.players.find((p) => p.id === id)?.since ?? Infinity;
  for (const e of mine.log) {
    const line = clueLine(v, e[0], base, { rise: e[2], run: e[3] });
    if (e[1] === "scan" && e[5]) counts.push({ line, on: e[4], sides: e[5] });
    if (e[1] === "scan" ? !e[4] : !e[4].length) empty.push(line);
    else if (e[1] === "scan" || e[4].some((h) => e[0] >= since(h[0]))) found.push(line);
  }
  if (level === "hard")
    for (const s of v.scorch) {
      if (String(s.from) === String(base)) continue;
      for (const [volley, rise, run, hits] of s.shots) {
        const line = clueLine(v, volley, s.from, { rise, run });
        // Hits on my own vaults say nothing about anyone else's.
        const own = mine.vaults.filter((p) => isOnLine(line.from, line, p)).length;
        if (hits > own) found.push(line);
        else if (!hits) empty.push(line);
      }
    }
  return { found, empty, counts };
}

/** How likely each grid point is to hold a rival's vault, roughly. Points where found lines cross stand out. */
function suspicion(v: FleetView, mine: Own, base: Point, level: BotLevel): { at: Point; weight: number }[] {
  const { found, empty, counts } = clues(v, mine, base, level);
  const taken = [...basePoints(v), ...mine.vaults].map(String);
  const spots: Point[] = [];
  for (let x = -v.size; x <= v.size; x++)
    for (let y = -v.size; y <= v.size; y++)
      if (!taken.includes(String([x, y])) && !empty.some((l) => isOnLine(l.from, l, [x, y]))) spots.push([x, y]);
  const on = found.map((l) => spots.filter((p) => isOnLine(l.from, l, p)).length);
  const side = spread(counts, spots);
  return spots.map((at, k) => {
    const lines = found.flatMap((l, i) => (isOnLine(l.from, l, at) ? [1 / on[i]] : []));
    return {
      at,
      weight: 0.01 * side[k] + lines.reduce((a, b) => a + b, 0) + (lines.length > 1 ? lines.length / 2 : 0),
    };
  });
}

/** 1 above a line (or left of a vertical one), 0 on it, -1 below. */
const sideOf = ({ from, rise, run }: PlacedLine, p: Point): number =>
  Math.sign(cross({ rise, run }, { run: p[0] - from[0], rise: p[1] - from[1] }));

/**
 * How crowded each point is, where 1 is average, so that every scan's counts come out right together. Comparing
 * two scans says how many vaults are between their lines. A vault may have moved since, so nothing is ruled out.
 */
function spread(counts: { line: PlacedLine; on: number; sides: Sides }[], spots: Point[]): number[] {
  const crowd = spots.map(() => 1);
  const parts = counts.map(({ line, on, sides }) => {
    const total = Math.max(1, on + sides[0] + sides[1]);
    // In the order below, on, above.
    return { of: spots.map((p) => sideOf(line, p) + 1), share: [sides[1], on, sides[0]].map((n) => n / total) };
  });
  // Fit one scan after another, over and over, until they agree.
  for (let pass = 0; pass < 8; pass++)
    for (const { of, share } of parts) {
      const now = [0, 0, 0];
      crowd.forEach((c, k) => (now[of[k]] += c));
      const scale = share.map((s, i) => (now[i] ? (Math.max(0.02, s) * spots.length) / now[i] : 0));
      crowd.forEach((c, k) => (crowd[k] = c * scale[of[k]]));
    }
  return crowd;
}

/**
 * How much there is to learn from counting both sides of a line, given the other scans this volley. It's the most
 * when the lines cut what's suspicious into even pieces.
 */
function news(path: PlacedLine, asked: PlacedLine[], spots: { at: Point; weight: number }[]): number {
  const pieces = new Map<number, number>();
  let all = 0;
  for (const { at, weight } of spots) {
    const piece = [path, ...asked].reduce((n, l) => n * 3 + sideOf(l, at) + 1, 0);
    pieces.set(piece, (pieces.get(piece) ?? 0) + weight);
    all += weight;
  }
  return [...pieces.values()].reduce((n, w) => n - (w / all) * Math.log(w / all), 0);
}

/** Choose lines. Easy mostly guesses and often forgets the storm. */
function aim(v: FleetView, mine: Own, base: Point, energy: number, bot: Bot): PlanLine[] {
  const { level, rng } = bot;
  const plan: PlanLine[] = [];
  const add = (kind: PlanLine["kind"], { rise, run }: Direction) => {
    const line: PlanLine = { kind, rise, run };
    if (!plan.some((x) => sameLine(x, line)))
      plan.push(v.bonus && canEarn(mine.log, line) ? written(line, base, bot) : line);
  };
  // What each chest is worth to this bot, in vaults. If everyone who can reach one goes for it, it sinks, so the more
  // there are, the fewer try.
  const captains = v.players.flatMap((p) => (p.base ? [{ group: groupOf(p), base: p.base }] : []));
  let chests = v.chests.map((c) => ({
    ...c,
    appeal: rng() < 1.3 / sidesReaching(c.at, captains) ? c.value / LOOT : 0,
  }));
  if (level === "easy") {
    const lucky = mine.log.filter((e) => e[1] === "fire" && e[4].length);
    for (let i = 0; i < Math.min(energy, 2); i++) {
      const way = chests.length && rng() < 0.4 ? directionTo(base, pick(rng, chests).at) : null;
      if (way) {
        add("fire", way);
        continue;
      }
      const again = lucky.length && rng() < 0.4 ? pick(rng, lucky) : null;
      add(again || rng() < 0.7 ? "fire" : "scan", again ? { rise: again[2], run: again[3] } : pick(rng, DIRECTIONS));
    }
    return plan;
  }
  // Medium remembers what a storm does only half the time.
  const storm = level === "hard" || rng() < 0.5 ? stormAt(v.storms, v.round) : null;
  const [dx, dy] = driftOf(storm) ?? [0, 0];
  let spots = suspicion(v, mine, base, level).map((s) => ({ ...s, at: [s.at[0] + dx, s.at[1] + dy] as Point }));
  const paths = DIRECTIONS.map((d) => ({ d, path: effectiveLine(storm, base, d) }));
  const asked: PlacedLine[] = [];
  for (let i = 0; i < energy; i++) {
    const scored = paths.map((x) => ({
      ...x,
      worth:
        spots.reduce((n, s) => n + (isOnLine(x.path.from, x.path, s.at) ? s.weight : 0), 0) +
        chests.reduce((n, c) => n + (isOnLine(x.path.from, x.path, c.at) ? c.appeal : 0), 0),
    }));
    const { d, path, worth: value } = best(scored, (x) => x.worth * jitter(rng, level === "hard" ? 0.3 : undefined));
    // Fire when there's a real chance. Otherwise asking quietly is often better.
    const treasure = chests.some((c) => c.appeal > 0 && isOnLine(path.from, path, c.at));
    if (treasure || value > 0.4 || rng() < 0.5) add("fire", d);
    else if (v.sides) {
      const ask = best(paths, (x) => news(x.path, asked, spots) * jitter(rng, 0.2));
      asked.push(ask.path);
      add("scan", ask.d);
      continue;
    } else add("scan", d);
    chests = chests.filter((c) => !isOnLine(path.from, path, c.at));
    // Look somewhere else with the next line.
    spots = spots.filter((s) => !isOnLine(path.from, path, s.at));
  }
  return plan;
}
