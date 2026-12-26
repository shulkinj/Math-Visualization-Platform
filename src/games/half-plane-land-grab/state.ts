/** What the game remembers. Everything survives JSON. */
import type { Skill } from "./bots";
import type { Claim, Land, Point, ZoneEvent } from "./map";
import type { PlayedClaim } from "./resolve";
import type { RoundPlan } from "./schedule";

export type Phase =
  /** Something new is explained. */
  | "intro"
  | "plan"
  /** The claims are out, and the show plays. The map still shows the land from before. */
  | "resolve"
  /** The land has changed hands. Highlights and a question. */
  | "review"
  | "final"
  | "over";

export interface Settings {
  rounds: number;
  reach: number;
  underdog: boolean;
  heat: boolean;
  /** Describe zones in words and symbols only, on students' devices. */
  zoneText: boolean;
  claimMs: number;
  autoAdvance: boolean;
}

export interface Player {
  id: string;
  name: string;
  /** Counts up from 0 and is never reused. It picks their shape. */
  seat: number;
  /** Position in `groups`. */
  group: number;
  bot?: true;
  skill?: Skill;
  here: boolean;
  gone?: true;
  /** Null until there's a place for them, at the start of a round. */
  hq: Point | null;
  /** The first round they play in. */
  since: number;
  /** The value of the land they brought in themselves. A team's players add up to its score. */
  worth: number;
  // For the awards.
  won: number;
  wonWorth: number;
  claimed: number;
  boom: number;
  contested: number;
  best: number;
}

/** Whoever owns land together: a team, or one player. */
export interface Group {
  /** Set for a team. */
  team?: string;
  reach: number;
  /** Points of value gained in the round just played. */
  gain: number;
  /** Where a team started. */
  center?: Point;
}

export interface Draft extends Claim {
  locked: boolean;
}

/** What was played in a round, and on which map, so it can be looked at again. */
export interface Played {
  round: number;
  land: Pick<Land, "owner" | "value">;
  zone: ZoneEvent | null;
  claims: PlayedClaim[];
}

export interface State {
  settings: Settings;
  phase: Phase;
  endsAt: number | null;
  round: number;
  plan: RoundPlan[];
  half: number;
  owner: number[];
  value: number[];
  players: Player[];
  groups: Group[];
  /** What each player has set up so far this round. Nothing for those who haven't touched anything. */
  claims: Record<string, Draft>;
  zone: ZoneEvent | null;
  last: Played | null;
  /** The average size of last round's claims. */
  typical: number | null;
  /** Which of the round's explanations is showing. */
  beat: number;
  calm: boolean;
  /** Nobody could claim anything more, so the game stopped early. */
  full?: true;
  seed: number;
  /** When each practice bot will act. */
  wake: Record<string, number>;
}

export const planOf = (s: State): RoundPlan => s.plan[s.round - 1];
export const playerOf = (s: State, id: string) => s.players.find((p) => p.id === id);
export const present = (s: State) => s.players.filter((p) => !p.gone);
/** Those who can make a claim this round. */
export const inRound = (s: State) => s.players.filter((p) => !p.gone && p.hq !== null && p.since <= s.round);
export const isLocked = (s: State, id: string) => !!s.claims[id]?.locked;
export const hasTeams = (s: State) => s.groups.some((g) => g.team !== undefined);
