/**
 * Copy this folder to src/games/<your-id>/ to start a new game. It is a complete, playable example:
 * everyone secretly picks a number, and a factor of the target scores its own value if nobody else chose it.
 */
import { pick } from "../../core/math";
import { defineGame, type GameEvent, type GamePlayer, type GameStep } from "../../multiplayer/game";
import meta from "./meta";

const TARGETS = [12, 16, 18, 20, 24, 28, 30];

/** Must survive JSON: plain objects, arrays, numbers, strings, booleans and null. */
interface State {
  phase: "pick" | "reveal" | "over";
  round: number;
  rounds: number;
  target: number;
  players: (GamePlayer & { here: boolean; score: number })[];
  picks: Record<string, number>;
}

export type Action = { type: "pick"; round: number; n: number };

/** What one student sees. Other students' picks are missing until the reveal, not just hidden by the screen. */
export interface PlayerView {
  phase: State["phase"];
  round: number;
  target: number;
  mine: number | null;
  /** How many have picked, out of how many. */
  picked: [number, number];
  picks: { name: string; n: number; points: number }[];
}

export type HostView = Omit<PlayerView, "mine">;

const pointsFor = (s: State, id: string): number => {
  const n = s.picks[id];
  const alone = Object.values(s.picks).filter((p) => p === n).length === 1;
  return n !== undefined && alone && s.target % n === 0 ? n : 0;
};

/** Reveal once everyone who is connected has picked. */
function settle(s: State): State {
  const here = s.players.filter((p) => p.here);
  if (s.phase !== "pick" || !here.length || here.some((p) => !s.picks[p.id])) return s;
  return reveal(s);
}

const reveal = (s: State): State => ({
  ...s,
  phase: "reveal",
  players: s.players.map((p) => ({ ...p, score: p.score + pointsFor(s, p.id) })),
});

function next(s: State, rng: () => number): State {
  if (s.phase === "pick") return reveal(s);
  if (s.round === s.rounds) return { ...s, phase: "over" };
  const others = TARGETS.filter((t) => t !== s.target);
  return { ...s, phase: "pick", round: s.round + 1, target: pick(rng, others), picks: {} };
}

const hostView = (s: State): HostView => ({
  phase: s.phase,
  round: s.round,
  target: s.target,
  picked: [Object.keys(s.picks).length, s.players.length],
  picks:
    s.phase === "pick"
      ? []
      : s.players.flatMap((p) => (s.picks[p.id] ? { name: p.name, n: s.picks[p.id], points: pointsFor(s, p.id) } : [])),
});

export default defineGame({
  meta,
  config: { rounds: { type: "number", label: "Rounds", default: 4, min: 1, max: 10, step: 1 } },

  init: ({ config, players, rng }): State => ({
    phase: "pick",
    round: 1,
    rounds: config.rounds,
    target: pick(rng, TARGETS),
    players: players.map((p) => ({ ...p, here: true, score: 0 })),
    picks: {},
  }),

  reduce(s: State, e: GameEvent<Action>, { rng }): GameStep<State> {
    switch (e.type) {
      case "action": {
        const { round, n } = e.action;
        if (s.phase !== "pick" || round !== s.round || s.picks[e.playerId]) return { state: s };
        return { state: settle({ ...s, picks: { ...s.picks, [e.playerId]: n } }) };
      }
      case "host":
        if (e.command === "skip") return { state: next(s, rng) };
        return { state: e.command === "end" ? { ...s, phase: "over" } : s };
      case "join": {
        const { player } = e;
        if (s.players.some((p) => p.id === player.id))
          return {
            state: { ...s, players: s.players.map((p) => (p.id === player.id ? { ...p, ...player, here: true } : p)) },
          };
        return { state: { ...s, players: [...s.players, { ...player, here: true, score: 0 }] } };
      }
      case "leave": {
        const players = e.gone
          ? s.players.filter((p) => p.id !== e.playerId)
          : s.players.map((p) => (p.id === e.playerId ? { ...p, here: false } : p));
        return { state: settle({ ...s, players }) };
      }
      case "tick":
        return { state: s };
    }
  },

  parseAction(raw): Action | null {
    const a = raw as Partial<Action> | null;
    if (a?.type !== "pick" || !Number.isInteger(a.round) || !Number.isInteger(a.n)) return null;
    return a.n! >= 1 && a.n! <= 30 ? { type: "pick", round: a.round!, n: a.n! } : null;
  },

  viewForPlayer: (s, id): PlayerView => ({ ...hostView(s), mine: s.picks[id] ?? null }),
  viewForHost: hostView,
  phase: (s) => ({ label: s.phase === "pick" ? "Pick a number" : "Look at the picks", endsAt: null }),
  isFinished: (s) => s.phase === "over",
  scores: (s) => Object.fromEntries(s.players.map((p) => [p.id, p.score])),
  secretOf: (s, id) => (s.phase === "pick" && s.picks[id] ? { mine: s.picks[id] } : null),
  botAction: (v, rng) =>
    v.phase === "pick" && v.mine === null
      ? { type: "pick", round: v.round, n: 1 + Math.floor(rng() * v.target) }
      : null,
});
