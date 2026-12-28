/** What the host and players say to each other. The relay carries these without reading them. */
import type { PhaseInfo } from "./game";
import type { NameMode } from "./names";
import type { ViewPatch } from "./viewDelta";

export type ToHost =
  /** "Call me this." With a pass, it's a nickname a teacher approved: see core/nicknamePass. */
  | { k: "name"; name: string; pass?: string }
  /** A move in the game. The game checks it. */
  | { k: "act"; a: unknown }
  /** "I missed something. Send me the whole view again." */
  | { k: "again" };

/**
 * Everything a student's screen needs. Sent whole each time it changes, so a missed message never matters. The one
 * exception is a game with `sendsChanges`: its view may come as changes to the last one, which is checked by number.
 */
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
  /** Counts the views sent to this student, for a game with `sendsChanges`. */
  viewN?: number;
  /** Instead of `view`: what changed since view number `viewN - 1`. */
  changes?: ViewPatch;
  /** The question on the board, if the teacher is showing one. */
  debrief?: string;
  result?: { score: number; podium: { name: string; score: number }[] };
}

export type ToPlayer =
  /** `clock` is the game clock at sending time, for countdowns. */
  { k: "state"; s: PlayerState; clock: number } | { k: "note"; text: string };
