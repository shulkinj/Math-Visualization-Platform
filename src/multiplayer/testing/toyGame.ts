import { defineGame, type GameEvent, type GamePlayer, type GameStep } from "../game";

/** A tiny game for testing the platform: everyone hides a word, and the words are shown once all are in. */
interface ToyState {
  players: (GamePlayer & { here: boolean })[];
  words: Record<string, string>;
  rounds: number;
  round: number;
  shown: boolean;
  startedAt: number;
}

type ToyAction = { hide: string } | { say: string };

export interface ToyView {
  round: number;
  shown: boolean;
  mine: string | null;
  words: Record<string, string>;
  players: string[];
}

const next = (s: ToyState): ToyState =>
  s.shown
    ? { ...s, shown: false, words: s.round < s.rounds ? {} : s.words, round: s.round + 1 }
    : { ...s, shown: true };

export const toyGame = defineGame({
  meta: {
    id: "toy",
    title: "Toy",
    blurb: "",
    genres: ["Strategy"],
    subject: "Arithmetic",
    topic: "Test",
    minPlayers: 2,
    maxPlayersPerPod: 4,
    estimatedMinutes: 1,
    mainOptions: ["rounds"],
    debriefPrompts: [],
  },
  config: { rounds: { type: "number", label: "Rounds", default: 2, min: 1, max: 5, step: 1 } },
  init: ({ config, players, now }): ToyState => ({
    players: players.map((p) => ({ ...p, here: true })),
    words: {},
    rounds: config.rounds,
    round: 1,
    shown: false,
    startedAt: now,
  }),
  reduce(s: ToyState, e: GameEvent<ToyAction>): GameStep<ToyState> {
    const setHere = (id: string, here: boolean) => s.players.map((p) => (p.id === id ? { ...p, here } : p));
    switch (e.type) {
      case "action": {
        if ("say" in e.action) return { state: s, effects: [{ type: "note", to: "all", text: e.action.say }] };
        if (s.shown || s.words[e.playerId]) return { state: s };
        const words = { ...s.words, [e.playerId]: e.action.hide };
        return { state: { ...s, words, shown: s.players.every((p) => !p.here || words[p.id]) } };
      }
      case "host":
        if (e.command === "skip") return { state: next(s) };
        return { state: e.command === "end" ? { ...s, round: s.rounds + 1 } : s };
      case "join":
        if (!s.players.some((p) => p.id === e.player.id))
          return { state: { ...s, players: [...s.players, { ...e.player, here: true }] } };
        return { state: { ...s, players: setHere(e.player.id, true) } };
      case "leave":
        return { state: { ...s, players: setHere(e.playerId, false) } };
      case "tick":
        return { state: s };
    }
  },
  parseAction(raw): ToyAction | null {
    const r = raw as { hide?: unknown; say?: unknown } | null;
    if (typeof r?.hide === "string") return { hide: r.hide };
    return typeof r?.say === "string" ? { say: r.say } : null;
  },
  viewForPlayer: (s, id): ToyView => ({
    round: s.round,
    shown: s.shown,
    mine: s.words[id] ?? null,
    words: s.shown ? s.words : {},
    players: s.players.map((p) => p.name),
  }),
  viewForHost: (s) => ({ round: s.round, in: Object.keys(s.words).length }),
  phase: (s) => ({ label: s.shown ? "Words" : "Hide a word", endsAt: null }),
  isFinished: (s) => s.round > s.rounds,
  scores: (s) => Object.fromEntries(s.players.map((p) => [p.id, s.words[p.id]?.length ?? 0])),
  secretOf: (s, id) => (s.shown ? null : (s.words[id] ?? null)),
  botAction: (v, rng) => (v.shown || v.mine ? null : { hide: `word-${Math.floor(rng() * 1e9)}` }),
  studentText: (a: ToyAction) => ("say" in a ? a.say : null),
});
