/**
 * The fleet ruleset: battleship with lines. Everyone hides two vaults, then fires or scans whole lines through
 * their own base to find the others'. Fired lines are public; what they hit is known only to the people involved.
 */
import { streamFor, type Direction } from "../../../core/math";
import type { GameContext, GameEvent, GamePlayer, GameStep, PhaseInfo } from "../../../multiplayer/game";
import { DIRECTIONS, isAllowed, type Point } from "../board";
import { BRIEF_MS, coefficientsOf, EQUATION_BONUS, readEq, wroteIt, skipsBriefing } from "../bonus";
import { makeStorm, pickStorm, stormAt, STORMS, type Storm, type StormEntry } from "./events";
import {
  autoHide,
  canEarn,
  canHide,
  canMove,
  energyFor,
  groupOf,
  lowestTerms,
  MOVE_COST,
  placeBase,
  RESPAWN_COINS,
  resolveVolley,
  sameLine,
  SHIELD_COST,
  START_COINS,
  VAULTS,
  type Killcam,
  type LogEntry,
  type Move,
  type PlanLine,
} from "./rules";
import { floatChests, type Claim, type FloatingChest } from "./treasure";

export const FLEET_POD = 8;
/** With a timer on, reports also move on by themselves, after a generous wait. */
const REPORT_MS = 90_000;

interface Player {
  id: string;
  name: string;
  teamId?: string;
  /** Which color and shape they are, 0 to 7. Null until they are on the board. */
  slot: number | null;
  here: boolean;
  /** Left for good. They leave the board when the next volley starts. */
  gone: boolean;
  coins: number;
  /** Had nothing left but this volley's bonus, so they still get a fresh start. */
  broke?: true;
  base: Point | null;
  vaults: Point[];
  /** Still choosing where to hide. */
  hiding: boolean;
  /** The first volley their current hiding places were in play. Older clues about them are out of date. */
  since: number;
}

/** Every line one player has fired, for the public map. */
export interface Scorch {
  from: Point;
  slot: number;
  shots: [volley: number, rise: number, run: number, vaultsHit: number][];
}

/** What the class hears about a finished volley. `moved` is null when moves aren't announced. */
export type Bulletin = [volley: number, moved: number | null, absorbed: number, reflected: number];

export interface State {
  ruleset: "fleet";
  seed: number;
  volleys: number;
  energy: number;
  size: number;
  hints: boolean;
  /** Whether a scan counts the vaults on each side of the line. */
  sides: boolean;
  /** How many chests float on the board. */
  chestCount: number;
  /** Floating now. None until the first volley. */
  chests: FloatingChest[];
  /** Every chest claimed or sunk so far. */
  claims: Claim[];
  /** Whether writing an equation earns a coin. */
  bonus: boolean;
  moveRange: number;
  announceMoves: boolean;
  threats: boolean;
  /** Who starts storms: nobody, the game every so often, or the teacher. */
  stormsBy: "off" | "random" | "host";
  stormEvery: number;
  stormKinds: Storm[];
  preview: boolean;
  /** Every storm so far, this volley's included. */
  storms: StormEntry[];
  /** The teacher's choice for the next volley. */
  nextStorm: Storm | null;
  /** Time to choose, or null for no limit. */
  planMs: number | null;
  /** 0 while everyone hides their vaults for the first time. */
  round: number;
  phase: "brief" | "hide" | "plan" | "report" | "reveal" | "over";
  endsAt: number | null;
  players: Player[];
  plans: Record<string, PlanLine[]>;
  /** Kept until the next volley, so the report can show them. */
  moves: Record<string, Move>;
  shields: Record<string, Direction>;
  /** Where vaults were before this volley, for anyone whose vaults have moved. */
  was: Record<string, Point[]>;
  bulletins: Bulletin[];
  /** Who is finished with this step. */
  done: string[];
  scorch: Scorch[];
  logs: Record<string, LogEntry[]>;
  /** This volley's hits, by the owner of the vault. */
  killcams: Record<string, Killcam[]>;
}

export type Action =
  /** Without `lock`, a draft: it's used if time runs out. */
  | { type: "hide"; round: number; vaults: Point[]; lock: boolean }
  | { type: "plan"; round: number; plan: PlanLine[]; move?: Move; shield?: Direction; lock: boolean }
  | { type: "ready"; round: number };

export interface PlayerInfo {
  id: string;
  name: string;
  teamId?: string;
  slot: number | null;
  coins: number;
  here: boolean;
  base: Point | null;
  since: number;
  done: boolean;
  /** Only once the game is over. */
  vaults?: Point[];
}

export interface HostView {
  ruleset: "fleet";
  round: number;
  rounds: number;
  phase: State["phase"];
  /** Whether writing an equation earns a coin. */
  bonus: boolean;
  size: number;
  /** Whether a private question about a line also counts the vaults on each side of it. */
  sides: boolean;
  /** How many chests float at once, and where they are. Everyone can see them. */
  chestCount: number;
  chests: FloatingChest[];
  claims: Claim[];
  players: PlayerInfo[];
  scorch: Scorch[];
  storms: StormEntry[];
  /** The kinds of storm that can come up. Empty when storms are off. */
  stormKinds: Storm[];
  /** Set when the teacher starts the storms: what they've lined up for the next volley. */
  nextStorm?: Storm | null;
  bulletins: Bulletin[];
}

/** What only this student (and, for vaults, their team) may see. */
export interface Own {
  vaults: Point[];
  hiding: boolean;
  /** While hiding or planning: the bases that can fire at them. A vault has to be somewhere one of these can hit. */
  rivals?: Point[];
  done: boolean;
  plan: PlanLine[];
  move?: Move;
  shield?: Direction;
  /** Before this volley, if any of them moved. */
  was?: Point[];
  log: LogEntry[];
  killcams: Killcam[];
}

export interface PlayerView extends HostView {
  energy: number;
  hints: boolean;
  moveRange: number;
  threats: boolean;
  /** Show where a storm will bend lines while planning. */
  preview: boolean;
  /** Null for someone who joins at the next volley. */
  mine: Own | null;
  /** Teammates' vaults. Only in team games. */
  allies?: { id: string; vaults: Point[] }[];
}

const onBoard = (s: State) => s.players.filter((p): p is Player & { base: Point } => p.base !== null);
const basesOf = (s: State) => onBoard(s).map((p) => p.base);
/** The bases that can fire at this player. */
const rivalsOf = (s: State, p: Player) => onBoard(s).flatMap((q) => (groupOf(q) === groupOf(p) ? [] : [q.base]));
const isRevealed = (s: State) => s.phase === "reveal" || s.phase === "over";
const deadline = (s: State, now: number) => (s.planMs === null ? null : now + s.planMs);

/** Give everyone who needs one a color, a base and coins. */
function seat(s: State): State {
  const players = s.players.map((p) => ({ ...p }));
  for (const [i, p] of players.entries()) {
    if (p.base) continue;
    const used = new Set(players.map((q) => q.slot));
    p.slot = Array.from({ length: FLEET_POD }, (_, n) => n).find((n) => !used.has(n)) ?? 0;
    p.base = placeBase(
      streamFor(`base:${s.round}:${i}`, s.seed),
      s.size,
      players.flatMap((q) => (q.base ? [q.base] : [])),
      [...players.flatMap((q) => q.vaults), ...s.scorch.map((x) => x.from), ...s.chests.map((c) => c.at)],
    );
    p.coins = START_COINS;
    p.hiding = true;
  }
  return { ...s, players };
}

/** Hide whatever hasn't been hidden yet. */
function finishHiding(s: State): State {
  if (!onBoard(s).some((p) => p.hiding)) return s;
  const bases = basesOf(s);
  return {
    ...s,
    players: s.players.map((p) => {
      if (!p.base || !p.hiding) return p;
      const rng = streamFor(`hide:${s.round}:${p.id}`, s.seed);
      return { ...p, hiding: false, vaults: autoHide(rng, p.vaults, bases, rivalsOf(s, p), s.size) };
    }),
  };
}

function startVolley(s: State, now: number): State {
  const round = s.round + 1;
  const players = s.players
    .filter((p) => !p.gone)
    .map((p): Player => {
      const { broke, ...rest } = p;
      if (!p.base) return { ...p, since: round };
      // Back in the game, somewhere new. A bonus coin comes along.
      if (p.coins > 0 && !broke) return p;
      return { ...rest, coins: p.coins + RESPAWN_COINS, vaults: [], hiding: true, since: round };
    });
  const next = seat({ ...s, round, players });
  const rng = streamFor(`storm:${round}`, s.seed);
  const storm =
    s.stormsBy === "random" && round % s.stormEvery === 0
      ? pickStorm(rng, round, s.stormKinds)
      : s.stormsBy === "host" && s.nextStorm
        ? makeStorm(rng, round, s.nextStorm)
        : null;
  return {
    ...next,
    chests: floatChests(
      streamFor(`treasure:${round}`, s.seed),
      s.size,
      s.chestCount,
      s.chests,
      onBoard(next).map((p) => ({ group: groupOf(p), base: p.base })),
    ),
    phase: "plan",
    endsAt: deadline(s, now),
    storms: storm ? [...s.storms, storm] : s.storms,
    nextStorm: null,
    plans: {},
    moves: {},
    shields: {},
    was: {},
    done: [],
    killcams: {},
  };
}

function resolve(before: State, now: number): State {
  const s = finishHiding(before);
  const fighters = onBoard(s);
  const { fired, log, killcams, coins, vaults, claims, ...totals } = resolveVolley(s.round, fighters, s.plans, {
    moves: s.moves,
    shields: s.shields,
    storm: stormAt(s.storms, s.round),
    size: s.size,
    sides: s.sides,
    chests: s.chests,
  });
  const slotOf = (id: string) => fighters.find((p) => p.id === id)?.slot ?? 0;
  const wrote = Object.fromEntries(
    fighters.map((p) => [
      p.id,
      s.bonus ? (s.plans[p.id] ?? []).filter((x) => canEarn(s.logs[p.id] ?? [], x) && wroteIt(p.base, x)) : [],
    ]),
  );
  const newLog = (id: string) =>
    log[id].map((e): LogEntry =>
      e[1] === "fire" && wrote[id].some((x) => x.rise === e[2] && x.run === e[3])
        ? [e[0], e[1], e[2], e[3], e[4], 1]
        : e,
    );
  const scorch = [...s.scorch];
  for (const p of fighters) {
    const shots = (fired[p.id] ?? []).map((x): Scorch["shots"][number] => [s.round, ...x]);
    if (!shots.length) continue;
    // A base is never used twice, so it says whose lines these are.
    const i = scorch.findIndex((x) => String(x.from) === String(p.base));
    if (i < 0) scorch.push({ from: p.base, slot: p.slot ?? 0, shots });
    else scorch[i] = { ...scorch[i], shots: [...scorch[i].shots, ...shots] };
  }
  return {
    ...s,
    phase: "report",
    endsAt: s.planMs === null ? null : now + REPORT_MS,
    players: s.players.map((p) => {
      if (!p.base) return p;
      const extra = wrote[p.id].length * EQUATION_BONUS;
      return {
        ...p,
        vaults: vaults[p.id],
        coins: coins[p.id] + extra,
        ...(coins[p.id] === 0 && { broke: true as const }),
      };
    }),
    scorch,
    chests: s.chests.filter((c) => !claims.some((x) => x.chest === c)),
    claims: [
      ...s.claims,
      ...claims.map(({ chest, by, sunk }): Claim => [s.round, ...chest.at, chest.value, by.map(slotOf), sunk ? 1 : 0]),
    ],
    logs: Object.fromEntries(fighters.map((p) => [p.id, [...(s.logs[p.id] ?? []), ...newLog(p.id)]])),
    killcams,
    was: Object.fromEntries(
      fighters.flatMap((p) => (String(p.vaults) === String(vaults[p.id]) ? [] : [[p.id, p.vaults]])),
    ),
    bulletins: [...s.bulletins, [s.round, s.announceMoves ? totals.moved : null, totals.absorbed, totals.reflected]],
    plans: {},
    done: [],
  };
}

function advance(s: State, now: number): State {
  switch (s.phase) {
    case "brief":
      // Seat anyone who joined during the briefing too, and clear away anyone who left.
      return seat({
        ...s,
        players: s.players.filter((p) => !p.gone),
        phase: "hide",
        endsAt: deadline(s, now),
        done: [],
      });
    case "hide":
      return startVolley(finishHiding(s), now);
    case "plan":
      return resolve(s, now);
    case "report":
      if (s.round < s.volleys) return startVolley(s, now);
      return { ...s, phase: "reveal", endsAt: s.planMs === null ? null : now + REPORT_MS, done: [], killcams: {} };
    case "reveal":
      return { ...s, phase: "over", endsAt: null };
    case "over":
      return s;
  }
}

/** Move on once everyone who is connected and on the board is done. Nobody needs a base for the briefing. */
function settle(s: State, now: number): State {
  if (s.phase === "over") return s;
  const waitingFor = (s.phase === "brief" ? s.players : onBoard(s)).filter((p) => p.here && !p.gone);
  return waitingFor.length && waitingFor.every((p) => s.done.includes(p.id)) ? advance(s, now) : s;
}

const update = (s: State, id: string, change: Partial<Player>): State => ({
  ...s,
  players: s.players.map((p) => (p.id === id ? { ...p, ...change } : p)),
});

const newPlayer = ({ id, name, teamId }: GamePlayer): Player => ({
  id,
  name,
  ...(teamId !== undefined && { teamId }),
  slot: null,
  here: true,
  gone: false,
  coins: 0,
  base: null,
  vaults: [],
  hiding: false,
  since: 1,
});

function act(s: State, id: string, a: Action, now: number): State {
  const p = s.players.find((x) => x.id === id);
  // Moves for an earlier volley can arrive late. They mean nothing now.
  if (!p || (!p.base && s.phase !== "brief") || a.round !== s.round || s.done.includes(id)) return s;
  const finish = (next: State) => settle({ ...next, done: [...s.done, id] }, now);
  if (a.type === "ready") return ["brief", "report", "reveal"].includes(s.phase) ? finish(s) : s;
  if (a.type === "hide") {
    if (!p.hiding || (s.phase !== "hide" && s.phase !== "plan")) return s;
    if (!canHide(a.vaults, basesOf(s), rivalsOf(s, p), s.size)) return s;
    if (!a.lock) return update(s, id, { vaults: a.vaults });
    if (a.vaults.length < VAULTS) return s;
    const hidden = update(s, id, { vaults: a.vaults, hiding: false });
    // Someone coming back hides first and then plans, in the same step.
    return s.phase === "hide" ? finish(hidden) : hidden;
  }
  if (s.phase !== "plan" || energyFor(a.plan.length, a.move, a.shield) > s.energy) return s;
  if (a.move && (p.hiding || !canMove(p.vaults, a.move, s.moveRange, basesOf(s), rivalsOf(s, p), s.size))) return s;
  if (a.plan.some((x, i) => a.plan.slice(0, i).some((y) => sameLine(x, y)))) return s;
  const { [id]: _m, ...moves } = s.moves;
  const { [id]: _s, ...shields } = s.shields;
  const next = {
    ...s,
    plans: { ...s.plans, [id]: a.plan },
    moves: a.move ? { ...moves, [id]: a.move } : moves,
    shields: a.shield ? { ...shields, [id]: a.shield } : shields,
  };
  return a.lock ? finish(next) : next;
}

/** The teacher starts a storm: now if nobody has locked in yet, otherwise next volley. Null takes it back. */
function startStorm(s: State, raw: unknown): State {
  const storm = (raw as { storm?: unknown } | null)?.storm;
  if (s.stormsBy !== "host" || (storm !== null && !s.stormKinds.includes(storm as Storm))) return s;
  if (s.phase === "reveal" || s.phase === "over") return s;
  const kind = storm as Storm | null;
  if (kind && s.phase === "plan" && !s.done.length && !stormAt(s.storms, s.round))
    return { ...s, storms: [...s.storms, makeStorm(streamFor(`storm:${s.round}`, s.seed), s.round, kind)] };
  return kind === s.nextStorm ? s : { ...s, nextStorm: kind };
}

const hostView = (s: State): HostView => ({
  ruleset: "fleet",
  round: s.round,
  rounds: s.volleys,
  phase: s.phase,
  bonus: s.bonus,
  size: s.size,
  sides: s.sides,
  chestCount: s.chestCount,
  chests: s.chests,
  claims: s.claims,
  players: s.players.map(({ id, name, teamId, slot, coins, here, base, since, vaults }) => ({
    id,
    name,
    ...(teamId !== undefined && { teamId }),
    slot,
    coins,
    here,
    base,
    since,
    done: s.done.includes(id),
    ...(isRevealed(s) && { vaults }),
  })),
  scorch: s.scorch,
  storms: s.storms,
  stormKinds: s.stormsBy === "off" ? [] : s.stormKinds,
  ...(s.stormsBy === "host" && { nextStorm: s.nextStorm }),
  bulletins: s.bulletins,
});

interface Setup extends GameContext {
  config: {
    volleys: number;
    energyPerVolley: number;
    arenaHalfSize: number;
    scanSides: boolean;
    treasure: number;
    intersectionHints: boolean;
    relocateRange: number;
    announceMoves: boolean;
    showThreats: boolean;
    events: string;
    eventEvery: number;
    eventMirror: boolean;
    eventSwap: boolean;
    eventDrift: boolean;
    eventPreview: boolean;
    equationBonus: boolean;
    tutorial: boolean;
    timer: string;
  };
  players: GamePlayer[];
}

const isNumber = (n: unknown): n is number => typeof n === "number";

export const fleet = {
  init({ config, players, now, rng }: Setup): State {
    const s: State = {
      ruleset: "fleet",
      seed: Math.floor(rng() * 2 ** 32),
      volleys: config.volleys,
      energy: config.energyPerVolley,
      size: config.arenaHalfSize,
      hints: config.intersectionHints,
      sides: config.scanSides,
      chestCount: config.treasure,
      chests: [],
      claims: [],
      bonus: config.equationBonus,
      moveRange: config.relocateRange,
      announceMoves: config.announceMoves,
      threats: config.showThreats,
      stormsBy: config.events as State["stormsBy"],
      stormEvery: config.eventEvery,
      stormKinds: STORMS.filter(
        (k) => ({ mirror: config.eventMirror, swap: config.eventSwap, drift: config.eventDrift })[k],
      ),
      preview: config.eventPreview,
      storms: [],
      nextStorm: null,
      planMs: config.timer === "off" ? null : Number(config.timer) * 1000,
      round: 0,
      phase: "hide",
      endsAt: null,
      players: players.map(newPlayer),
      plans: {},
      moves: {},
      shields: {},
      was: {},
      bulletins: [],
      done: [],
      scorch: [],
      logs: {},
      killcams: {},
    };
    return seat(
      config.tutorial
        ? { ...s, phase: "brief", endsAt: s.planMs === null ? null : now + BRIEF_MS }
        : { ...s, endsAt: deadline(s, now) },
    );
  },

  reduce(s: State, e: GameEvent<Action>, { now }: GameContext): GameStep<State> {
    switch (e.type) {
      case "action":
        return { state: act(s, e.playerId, e.action, now) };
      case "host":
        if (e.command === "choose") {
          if (skipsBriefing(e.choice)) return { state: s.phase === "brief" ? advance(s, now) : s };
          return { state: startStorm(s, e.choice) };
        }
        if (e.command === "skip") return { state: advance(s, now) };
        if (e.command === "end" && s.phase !== "over") return { state: { ...s, phase: "over", endsAt: null } };
        return { state: s };
      case "join": {
        const { id, name } = e.player;
        if (s.players.some((p) => p.id === id)) return { state: update(s, id, { name, here: true, gone: false }) };
        return { state: { ...s, players: [...s.players, newPlayer(e.player)] } };
      }
      case "leave":
        return { state: settle(update(s, e.playerId, { here: false, gone: e.gone }), now) };
      case "tick":
        return { state: s.endsAt !== null && now >= s.endsAt ? advance(s, now) : s };
    }
  },

  parseAction(raw: unknown): Action | null {
    const a = raw as Record<string, unknown> | null;
    if (!a || typeof a !== "object" || !isNumber(a.round)) return null;
    const { round } = a;
    const lock = a.lock === true;
    if (a.type === "ready") return { type: "ready", round };
    if (a.type === "hide") {
      if (!Array.isArray(a.vaults) || a.vaults.length > VAULTS) return null;
      const vaults: Point[] = [];
      for (const v of a.vaults as unknown[]) {
        if (!Array.isArray(v) || v.length !== 2 || !v.every(Number.isInteger)) return null;
        const [x, y] = v as Point;
        vaults.push([x + 0, y + 0]); // "+ 0" turns -0 into 0
      }
      return { type: "hide", round, vaults, lock };
    }
    if (a.type !== "plan" || !Array.isArray(a.plan) || a.plan.length > 10) return null;
    const plan: PlanLine[] = [];
    for (const x of a.plan as unknown[]) {
      const { kind, rise, run, eq } = (x ?? {}) as Record<string, unknown>;
      if ((kind !== "fire" && kind !== "scan") || !isNumber(rise) || !isNumber(run)) return null;
      if (!isAllowed({ rise, run })) return null;
      plan.push({ kind, ...lowestTerms({ rise, run }), ...readEq(eq) });
    }
    const extra: { move?: Move; shield?: Direction } = {};
    if (a.move !== undefined) {
      const { vault, dx, dy } = (a.move ?? {}) as Record<string, unknown>;
      if (![vault, dx, dy].every(Number.isInteger)) return null;
      extra.move = { vault: vault as number, dx: (dx as number) + 0, dy: (dy as number) + 0 };
    }
    if (a.shield !== undefined) {
      const { rise, run } = (a.shield ?? {}) as Record<string, unknown>;
      if (!isNumber(rise) || !isNumber(run) || !isAllowed({ rise, run })) return null;
      extra.shield = lowestTerms({ rise, run });
    }
    return { type: "plan", round, plan, ...extra, lock };
  },

  viewForPlayer(s: State, id: string): PlayerView {
    const p = s.players.find((x) => x.id === id);
    const allies = s.players.filter((x) => x.id !== id && p?.teamId !== undefined && x.teamId === p.teamId);
    return {
      ...hostView(s),
      energy: s.energy,
      hints: s.hints,
      moveRange: s.moveRange,
      threats: s.threats,
      preview: s.preview,
      mine: p?.base
        ? {
            vaults: p.vaults,
            hiding: p.hiding,
            ...((p.hiding || s.phase === "plan") && { rivals: rivalsOf(s, p) }),
            done: s.done.includes(id),
            plan: s.plans[id] ?? [],
            ...(s.moves[id] && { move: s.moves[id] }),
            ...(s.shields[id] && { shield: s.shields[id] }),
            ...(s.was[id] && { was: s.was[id] }),
            log: s.logs[id] ?? [],
            killcams: s.killcams[id] ?? [],
          }
        : null,
      ...(allies.length > 0 && { allies: allies.map((x) => ({ id: x.id, vaults: x.vaults })) }),
    };
  },
  viewForHost: hostView,

  phase(s: State): PhaseInfo {
    const label = {
      brief: "Captain's briefing",
      hide: "Hide your vaults",
      plan: `Volley ${s.round} of ${s.volleys}: plan`,
      report: `Volley ${s.round} of ${s.volleys}: what happened`,
      reveal: "Every vault revealed",
      over: "Finished",
    }[s.phase];
    return { label, endsAt: s.endsAt };
  },
  isFinished: (s: State) => s.phase === "over",
  scores: (s: State): Record<string, number> => Object.fromEntries(s.players.map((p) => [p.id, p.coins])),

  secretOf(s: State, id: string): unknown {
    if (isRevealed(s)) return null;
    const p = s.players.find((x) => x.id === id);
    const secrets: object[] = [];
    if (p?.vaults.length) secrets.push({ vaults: p.vaults });
    if (s.plans[id]?.length) secrets.push({ plan: s.plans[id] });
    if (s.moves[id]) secrets.push({ move: s.moves[id] });
    if (s.shields[id]) secrets.push({ shield: s.shields[id] });
    if (s.was[id]) secrets.push({ was: s.was[id] });
    if (s.logs[id]?.length) secrets.push({ log: s.logs[id] });
    if (s.killcams[id]) secrets.push({ killcams: s.killcams[id] });
    return secrets;
  },
  sameGroup(s: State, a: string, b: string): boolean {
    const [p, q] = [a, b].map((id) => s.players.find((x) => x.id === id));
    return !!p && !!q && groupOf(p) === groupOf(q);
  },

  /** Random moves. A bot sometimes leaves its vaults to chance, to try out the automatic hiding. */
  botAction(v: PlayerView, rng: () => number): Action | null {
    const { mine, round } = v;
    if (!mine || mine.done) return null;
    if (v.phase === "brief" || v.phase === "report" || v.phase === "reveal") return { type: "ready", round };
    if (mine.hiding) {
      const any = () => Math.floor(rng() * (2 * v.size + 1)) - v.size;
      const vaults: Point[] = [];
      while (vaults.length < VAULTS) {
        const p: Point = [any(), any()];
        if (canHide([...vaults, p], basePoints(v), mine.rivals ?? [], v.size)) vaults.push(p);
      }
      return { type: "hide", round, vaults, lock: true };
    }
    if (v.phase !== "plan") return null;
    const plan: PlanLine[] = [];
    let energy = v.energy;
    const extra: { move?: Move; shield?: Direction } = {};
    if (energy >= MOVE_COST && rng() < 0.3) {
      const by = () => Math.floor(rng() * (2 * v.moveRange + 1)) - v.moveRange;
      const move = { vault: Math.floor(rng() * VAULTS), dx: by(), dy: by() };
      if (canMove(mine.vaults, move, v.moveRange, basePoints(v), mine.rivals ?? [], v.size)) {
        extra.move = move;
        energy -= MOVE_COST;
      }
    }
    if (energy >= SHIELD_COST && rng() < 0.4) {
      extra.shield = DIRECTIONS[Math.floor(rng() * DIRECTIONS.length)];
      energy -= SHIELD_COST;
    }
    for (let i = Math.floor(rng() * (energy + 1)); i > 0; i--) {
      const line: PlanLine = {
        kind: rng() < 0.7 ? "fire" : "scan",
        ...DIRECTIONS[Math.floor(rng() * DIRECTIONS.length)],
      };
      // Someone's base, so the equation is right only sometimes.
      if (rng() < 0.5) line.eq = coefficientsOf(basePoints(v)[0], line);
      if (!plan.some((x) => sameLine(x, line))) plan.push(line);
    }
    return { type: "plan", round, plan, ...extra, lock: rng() < 0.8 };
  },
};

export const basePoints = (v: HostView): Point[] => v.players.flatMap((p) => (p.base ? [p.base] : []));
