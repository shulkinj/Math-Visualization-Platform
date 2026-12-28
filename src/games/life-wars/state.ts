/** What the game remembers. Everything survives JSON. */
import type { Planting } from "./layout";

export type Phase =
  /** The rules of Life, before the first round. */
  | "intro"
  | "place"
  /** Every placement is out, and the board runs. Nobody has scored yet. */
  | "run"
  | "review"
  | "final"
  | "over";

export interface Settings {
  rounds: number;
  generations: number;
  /** The most cells each player may place. */
  cells: number;
  wild: number;
  /** Test runs each round, or null for no limit. */
  tests: number | null;
  placeMs: number;
  autoAdvance: boolean;
}

export interface Player {
  id: string;
  name: string;
  /** Counts up from 0 and is never reused. */
  seat: number;
  /** Position in `groups`. */
  group: number;
  here: boolean;
  gone?: true;
  score: number;
  /** The most cells held at the end of one round. */
  best: number;
  /** Cells born in other colors' zones, over the whole game. */
  away: number;
  /** Cells that ended a round in a pattern that had settled, over the whole game. */
  still: number;
  /** The biggest gain from one round to the next. */
  rise: number;
  /** Cells held at the end of the last round played, if any. */
  held?: number;
}

/** Whoever shares a color: a team, or one player. */
export interface Group {
  /** Set for a team. */
  team?: string;
}

export interface Placement {
  /** Packed. */
  cells: string;
  locked: boolean;
}

/** A round that has been played, and what each place in the grid held at the end. */
export interface Played extends Planting {
  held: number[];
  /** See `Player`. */
  away: number[];
  still: number[];
  wildHeld: number;
}

export interface State {
  settings: Settings;
  phase: Phase;
  endsAt: number | null;
  round: number;
  players: Player[];
  groups: Group[];
  cols: number;
  rows: number;
  /** The seat at each place in the grid this round, or EMPTY. */
  places: number[];
  /** This round's wild cells, packed. */
  wild: string;
  /** By player id. Nothing for those who haven't placed a cell. */
  placed: Record<string, Placement>;
  /** Players who are done looking at this phase. */
  ready: string[];
  last: Played | null;
  seed: number;
}

export const playerOf = (s: State, id: string) => s.players.find((p) => p.id === id);
export const present = (s: State) => s.players.filter((p) => !p.gone);
/** Those with a zone this round. */
export const inRound = (s: State) => s.players.filter((p) => !p.gone && s.places.includes(p.seat));
export const isLocked = (s: State, id: string) => !!s.placed[id]?.locked;
export const hasTeams = (s: State) => s.groups.some((g) => g.team !== undefined);
/** Everyone's points together, for each group. Those who left still count for their team. */
export const groupScores = (s: State) =>
  s.groups.map((_, g) => s.players.reduce((sum, p) => sum + (p.group === g ? p.score : 0), 0));
