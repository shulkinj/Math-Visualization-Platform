/** The classic ruleset: everyone aims one line at shared targets, and a target two lines hit is destroyed. */
import { isOnLine, streamFor, type Direction } from "../../core/math";
import type { GameContext, GameEvent, GamePlayer, GameStep, PhaseInfo } from "../../multiplayer/game";
import { BRIEF_MS, coefficientsOf, EQUATION_BONUS, readEq, wroteIt, type WrittenLine, skipsBriefing } from "./bonus";
import { DIRECTIONS, isAllowed, makeBoard, type Point, type Target } from "./board";

export const COMBO = { hits: 3, bonus: 2 };

/** With a timer on, the replay also moves on by itself, after a generous wait. */
const REPLAY_MS = 90_000;

interface Player {
  id: string;
  name: string;
  /** Which color and shape they are, 0 to 5. Null until their first round starts. */
  slot: number | null;
  here: boolean;
  /** Left for good. Their line stays until the round ends. */
  gone: boolean;
  score: number;
}

export interface Pick extends WrittenLine {
  locked: boolean;
}

/** How a player's shot turned out. */
export interface Shot {
  id: string;
  rise: number;
  run: number;
  /** Targets (by index) that only this line hit. */
  won: number[];
  /** Targets this line hit along with someone else's. */
  lost: number[];
  combo: boolean;
  /** Wrote the line's equation, for a point that is counted in `points`. */
  wrote?: true;
  points: number;
}

export interface State {
  ruleset: "classic";
  seed: number;
  rounds: number;
  /** Time to choose, or null for no limit. */
  aimMs: number | null;
  round: number;
  /** Whether writing the equation earns a point. */
  bonus: boolean;
  phase: "brief" | "aim" | "replay" | "over";
  endsAt: number | null;
  players: Player[];
  /** This round's bases and choices, by player id. Late joiners have none until the next round. */
  bases: Record<string, Point>;
  targets: Target[];
  picks: Record<string, Pick>;
  shots: Shot[];
  /** Who has finished looking at the replay. */
  ready: string[];
}

export type Action =
  /** The current choice, sent quietly so it can be locked if time runs out. */
  ({ type: "aim" | "lock"; round: number } & WrittenLine) | { type: "ready"; round: number };

interface PlayerInfo {
  id: string;
  name: string;
  slot: number | null;
  score: number;
  here: boolean;
  base: Point | null;
  /** Aiming: locked in. Replay: ready to go on. */
  done: boolean;
}

export interface HostView {
  ruleset: "classic";
  round: number;
  rounds: number;
  phase: State["phase"];
  /** Whether writing the equation earns a point. */
  bonus: boolean;
  players: PlayerInfo[];
  targets: Target[];
  /** Empty until everyone's lines are revealed. */
  shots: Shot[];
}

export interface PlayerView extends HostView {
  /** This student's own choice, or null if they join next round. */
  mine: Pick | null;
}

/** Score a round. Pure arithmetic on whole numbers, so "on the line" is exact. */
export function resolveShots(
  bases: Record<string, Point>,
  targets: Target[],
  picks: Record<string, Direction>,
): Shot[] {
  const hitters = targets.map((t) => Object.keys(picks).filter((id) => isOnLine(bases[id], picks[id], t.at)));
  return Object.entries(picks).map(([id, { rise, run }]) => {
    const hit = targets.map((_, i) => i).filter((i) => hitters[i].includes(id));
    const won = hit.filter((i) => hitters[i].length === 1);
    const combo = won.length >= COMBO.hits;
    const points = won.reduce((sum, i) => sum + targets[i].value, 0) + (combo ? COMBO.bonus : 0);
    return { id, rise, run, won, lost: hit.filter((i) => hitters[i].length > 1), combo, points };
  });
}

function startRound(s: State, round: number, now: number): State {
  const players = s.players.filter((p) => !p.gone).map((p) => ({ ...p }));
  const used = new Set(players.map((p) => p.slot));
  for (const p of players)
    if (p.slot === null) {
      p.slot = [0, 1, 2, 3, 4, 5].find((n) => !used.has(n)) ?? 0;
      used.add(p.slot);
    }
  // Each board has its own random stream, so it depends only on the seed, the round and the number of players.
  const board = makeBoard(streamFor(`round:${round}`, s.seed), Math.max(1, players.length));
  return {
    ...s,
    round,
    phase: "aim",
    endsAt: s.aimMs === null ? null : now + s.aimMs,
    players,
    bases: Object.fromEntries(players.map((p, i) => [p.id, board.bases[i]])),
    targets: board.targets,
    picks: Object.fromEntries(players.map((p) => [p.id, { rise: 1, run: 1, locked: false }])),
    shots: [],
    ready: [],
  };
}

function reveal(s: State, now: number): State {
  const shots = resolveShots(s.bases, s.targets, s.picks).map((x): Shot =>
    s.bonus && wroteIt(s.bases[x.id], s.picks[x.id]) ? { ...x, wrote: true, points: x.points + EQUATION_BONUS } : x,
  );
  const points = new Map(shots.map((x) => [x.id, x.points]));
  return {
    ...s,
    phase: "replay",
    endsAt: s.aimMs === null ? null : now + REPLAY_MS,
    picks: Object.fromEntries(Object.entries(s.picks).map(([id, p]) => [id, { ...p, locked: true }])),
    shots,
    players: s.players.map((p) => ({ ...p, score: p.score + (points.get(p.id) ?? 0) })),
  };
}

function advance(s: State, now: number): State {
  // Set the board up again, in case someone joined during the briefing.
  if (s.phase === "brief") return startRound(s, s.round, now);
  if (s.phase === "aim") return reveal(s, now);
  if (s.phase === "replay" && s.round < s.rounds) return startRound(s, s.round + 1, now);
  return { ...s, phase: "over", endsAt: null };
}

/** Move on once everyone who is connected is done. Nobody waits for a student who has lost their connection. */
function settle(s: State, now: number): State {
  const here = s.players.filter((p) => p.here && !p.gone);
  if (!here.length || s.phase === "over") return s;
  const waitingFor =
    s.phase === "aim"
      ? here.filter((p) => s.picks[p.id] && !s.picks[p.id].locked)
      : here.filter((p) => !s.ready.includes(p.id));
  // Someone must actually be playing this round, not just waiting for the next one.
  if (s.phase === "aim" && !here.some((p) => s.picks[p.id])) return s;
  return waitingFor.length ? s : advance(s, now);
}

const update = (s: State, id: string, change: Partial<Player>): State => ({
  ...s,
  players: s.players.map((p) => (p.id === id ? { ...p, ...change } : p)),
});

const hostView = (s: State): HostView => ({
  ruleset: s.ruleset,
  round: s.round,
  rounds: s.rounds,
  phase: s.phase,
  bonus: s.bonus,
  players: s.players
    .filter((p) => !p.gone || s.bases[p.id])
    .map(({ id, name, slot, score, here }) => ({
      id,
      name,
      slot,
      score,
      here,
      base: s.bases[id] ?? null,
      done: s.phase === "aim" ? !!s.picks[id]?.locked : s.ready.includes(id),
    })),
  targets: s.targets,
  shots: s.shots,
});

interface Setup extends GameContext {
  config: { rounds: number; timer: string; equationBonus: boolean; tutorial: boolean };
  players: GamePlayer[];
}

export const classic = {
  init({ config, players, now, rng }: Setup): State {
    const s = startRound(
      {
        ruleset: "classic",
        seed: Math.floor(rng() * 2 ** 32),
        rounds: config.rounds,
        aimMs: config.timer === "off" ? null : Number(config.timer) * 1000,
        bonus: config.equationBonus,
        round: 0,
        phase: "aim",
        endsAt: null,
        players: players.map(({ id, name }) => ({ id, name, slot: null, here: true, gone: false, score: 0 })),
        bases: {},
        targets: [],
        picks: {},
        shots: [],
        ready: [],
      },
      1,
      now,
    );
    return config.tutorial ? { ...s, phase: "brief", endsAt: s.aimMs === null ? null : now + BRIEF_MS } : s;
  },

  reduce(s: State, e: GameEvent<Action>, { now }: GameContext): GameStep<State> {
    switch (e.type) {
      case "action": {
        const { action: a, playerId: id } = e;
        // Moves for an earlier round can arrive late. They mean nothing now.
        if (a.round !== s.round) return { state: s };
        if (a.type === "ready") {
          if ((s.phase !== "replay" && s.phase !== "brief") || s.ready.includes(id)) return { state: s };
          return { state: settle({ ...s, ready: [...s.ready, id] }, now) };
        }
        const old = s.picks[id];
        if (s.phase !== "aim" || !old || old.locked) return { state: s };
        const mine: Pick = { rise: a.rise, run: a.run, locked: a.type === "lock", ...(a.eq && { eq: a.eq }) };
        return { state: settle({ ...s, picks: { ...s.picks, [id]: mine } }, now) };
      }
      case "host":
        if (e.command === "choose")
          return { state: s.phase === "brief" && skipsBriefing(e.choice) ? advance(s, now) : s };
        if (e.command === "skip") return { state: advance(s, now) };
        if (e.command === "end") return { state: { ...s, phase: "over", endsAt: null } };
        return { state: s };
      case "join": {
        const { id, name } = e.player;
        if (s.players.some((p) => p.id === id)) return { state: update(s, id, { name, here: true, gone: false }) };
        const player: Player = { id, name, slot: null, here: true, gone: false, score: 0 };
        return { state: { ...s, players: [...s.players, player] } };
      }
      case "leave":
        return { state: settle(update(s, e.playerId, { here: false, gone: e.gone }), now) };
      case "tick":
        return { state: s.endsAt !== null && now >= s.endsAt ? advance(s, now) : s };
    }
  },

  parseAction(raw: unknown): Action | null {
    const a = raw as Record<string, unknown> | null;
    if (!a || typeof a !== "object" || typeof a.round !== "number") return null;
    if (a.type === "ready") return { type: "ready", round: a.round };
    if ((a.type !== "aim" && a.type !== "lock") || typeof a.rise !== "number" || typeof a.run !== "number") return null;
    const { type, round, rise, run } = a as { type: "aim" | "lock"; round: number; rise: number; run: number };
    return isAllowed({ rise, run }) ? { type, round, rise, run, ...readEq(a.eq) } : null;
  },

  viewForPlayer: (s: State, id: string): PlayerView => ({ ...hostView(s), mine: s.picks[id] ?? null }),
  viewForHost: hostView,

  phase: (s: State): PhaseInfo => ({
    label:
      s.phase === "brief"
        ? "Captain's briefing"
        : `Round ${s.round} of ${s.rounds}: ${s.phase === "aim" ? "aim your line" : "look at the replay"}`,
    endsAt: s.endsAt,
  }),
  isFinished: (s: State) => s.phase === "over",
  scores: (s: State): Record<string, number> => Object.fromEntries(s.players.map((p) => [p.id, p.score])),
  secretOf: (s: State, id: string) => {
    const p = s.phase === "aim" ? s.picks[id] : undefined;
    return p ? { rise: p.rise, run: p.run } : null;
  },

  botAction(v: PlayerView, rng: () => number): Action | null {
    if (v.phase === "replay" || v.phase === "brief") return v.mine ? { type: "ready", round: v.round } : null;
    if (v.phase !== "aim" || !v.mine || v.mine.locked) return null;
    const { rise, run } = DIRECTIONS[Math.floor(rng() * DIRECTIONS.length)];
    const base = v.players.find((p) => p.base)!.base!; // someone's base, so the answer is right only sometimes
    const eq = rng() < 0.5 ? { eq: coefficientsOf(base, { rise, run }) } : {};
    return { type: rng() < 0.3 ? "aim" : "lock", round: v.round, rise, run, ...eq };
  },
};
