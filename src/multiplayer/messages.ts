/** What the host and players say to each other. The relay carries these without reading them. */
import type { PhaseInfo } from "./game";
import type { NameMode } from "./names";

export type ToHost =
  /** "Call me this." */
  | { k: "name"; name: string }
  /** A move in the game. The game checks it. */
  | { k: "act"; a: unknown };

/** Everything a student's screen needs. Sent whole each time it changes, so a missed message never matters. */
export interface PlayerState {
  /** `name`: choosing a name. `lobby`: waiting for the start. `waiting`: every pod is full. */
  stage: "name" | "lobby" | "waiting" | "play" | "end";
  nameMode: NameMode;
  name: string | null;
  /** Why the last name was refused. */
  nameProblem?: string;
  game?: { id: string; title: string };
  /** Which pod, counting from 1, if there is more than one. */
  pod?: number;
  paused?: boolean;
  phase?: PhaseInfo;
  view?: unknown;
  /** The question on the board, if the teacher is showing one. */
  debrief?: string;
  result?: { score: number; podium: { name: string; score: number }[] };
}

export type ToPlayer =
  /** `clock` is the game clock at sending time, for countdowns. */
  { k: "state"; s: PlayerState; clock: number } | { k: "note"; text: string };
