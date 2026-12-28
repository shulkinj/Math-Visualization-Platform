/** The whole class: who's here, their points so far, and the pods of the round being played. */
import type { Movement, PodCount, PodMode, PodRound, Tier } from "../../multiplayer/pods";
import type { Skill } from "./bots";
import type { Pod } from "./pod";

export const MAX_POD = 4;

export interface Settings {
  levels: number;
  mode: PodMode;
  finals: boolean;
  podCount: PodCount;
  preferredPodSize: number;
  turnMs: number;
  roundMs: number;
}

/**
 * `break`: the last round's results, then everyone moves to their next pod. `play`: every pod plays its own game.
 * `results`: the end, still on screen. `over`: finished.
 */
export type Phase = "break" | "play" | "results" | "over";

export interface Player {
  id: string;
  name: string;
  /** In the order they joined. */
  seat: number;
  bot?: Skill;
  /** Points from finished rounds. */
  total: number;
  /** Left for good. */
  gone: boolean;
  /** Lost their connection. */
  away: boolean;
  /** The first round they could have been put in a pod. */
  since: number;
  /** The pod they're looking at while they have no game of their own. */
  watch: number | null;
}

export interface PodRecord {
  id: number;
  name: string;
  tier: Tier | null;
  championship: boolean;
  rows: { player: string; points: number; docks: number; place: number }[];
}
export interface LevelRecord {
  level: number;
  pods: PodRecord[];
  bench: string[];
}

export interface State {
  settings: Settings;
  seed: number;
  calm: boolean;
  phase: Phase;
  endsAt: number | null;
  /** The round being played, or the next one during a break. From 1. */
  level: number;
  players: Player[];
  /** During a break, the next round's, not started. */
  pods: Pod[];
  history: LevelRecord[];
}

export const playerOf = (s: State, id: string) => s.players.find((p) => p.id === id);
export const podOf = (s: State, id: string) => s.pods.find((p) => p.seats.some((x) => x.player === id));
export const roundsOf = (s: State): PodRound[] =>
  s.history.map((r) => ({ pods: r.pods.map((p) => p.rows.map((x) => x.player)), bench: r.bench }));

/** Points so far, with the round being played. */
export function totalOf(s: State, p: Player): number {
  if (s.phase !== "play") return p.total;
  return p.total + (podOf(s, p.id)?.seats.find((x) => x.player === p.id)?.points ?? 0);
}

export interface Rank {
  player: Player;
  total: number;
  rank: number;
  /** Places gained since the round began, or over the last round during a break. */
  gained: number;
}

/** Everyone still here, best first. Equal points share a rank. */
export function ranking(s: State): Rank[] {
  const here = s.players.filter((p) => !p.gone);
  const last = s.phase === "play" ? undefined : s.history.at(-1);
  const lately = new Map(last?.pods.flatMap((p) => p.rows.map((r) => [r.player, r.points] as const)));
  const now = here.map((p) => totalOf(s, p));
  const then = here.map((p) => p.total - (lately.get(p.id) ?? 0));
  const place = (all: number[], n: number) => 1 + all.filter((x) => x > n).length;
  return here
    .map((player, i) => {
      const rank = place(now, now[i]);
      return { player, total: now[i], rank, gained: place(then, then[i]) - rank };
    })
    .sort((a, b) => a.rank - b.rank || a.player.seat - b.player.seat);
}

/** Up or down the ladder since the last round. Null unless both rounds were on it. */
export function movementIn(s: State, id: string): Movement | null {
  const now = podOf(s, id);
  const before = (s.phase === "play" || s.phase === "break" ? s.history.at(-1) : s.history.at(-2))?.pods.find((p) =>
    p.rows.some((r) => r.player === id),
  );
  if (!now?.tier || !before?.tier) return null;
  return now.id < before.id ? "up" : now.id > before.id ? "down" : "same";
}

/** Whoever won the championship pod, and whoever has the most points overall. Several if they tie, none for 0. */
export function champions(s: State): { finals: string[]; season: string[] } {
  const final = s.history.at(-1)?.pods.find((p) => p.championship);
  return {
    finals: (s.phase === "results" || s.phase === "over" ? final?.rows : undefined)?.filter((r) => r.place === 1 && r.points > 0).map((r) => r.player) ?? [], // prettier-ignore
    season: ranking(s).filter((r) => r.rank === 1 && r.total > 0).map((r) => r.player.id), // prettier-ignore
  };
}
