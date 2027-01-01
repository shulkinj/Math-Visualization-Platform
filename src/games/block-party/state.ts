/** The whole class: who's here, their points so far, and every team's go at the board they all share. */
import type { Difficulty, Puzzle } from "./boards";
import type { Run } from "./run";

/**
 * `convoy`: a team plans one block each and runs them all together. `clockwork`: everyone has a team of their own, and
 * one block to get past the gray ones.
 */
export type Mode = "convoy" | "clockwork";

export interface Settings {
  mode: Mode;
  rounds: number;
  /** `climb` goes from easy to hard. */
  difficulty: Difficulty | "climb";
  teamSize: 2 | 3 | 4;
  /** Make new teams every round. */
  mix: boolean;
  /** Null for no limit. */
  roundMs: number | null;
}

/** `meet`: everyone finds their team. `play`: plan and run. `show`: the best runs, once the round is over. */
export type Phase = "meet" | "play" | "show" | "over";

export interface Player {
  id: string;
  name: string;
  /** Points from finished rounds. */
  total: number;
  /** Left for good. */
  gone: boolean;
  /** Lost their connection. */
  away: boolean;
  /** When they last did something. */
  acted: number;
  /** They've done nothing for a while, so their team can plan their block too. */
  idle: boolean;
}

export interface Finish {
  turns: number;
  points: number;
  routes: string[];
  /** On the game's clock. */
  at: number;
}

export interface Team {
  id: number;
  /** Player ids. */
  members: string[];
  /** Who plans each block. Null means anyone on the team. */
  owners: (string | null)[];
  /** One for each block. */
  routes: string[];
  /** Who has asked to run. Any change to a route clears it. */
  votes: string[];
  /** When the run starts by itself, once someone has asked. */
  goAt: number | null;
  /** The run on screen, and when it's been seen. Routes can't change until then. */
  running: { run: Run; until: number } | null;
  last: Run | null;
  runs: number;
  /** Runs that ended in a bump. */
  bumps: number;
  /** The most blocks that got home in a run, for a team that never gets them all there. */
  most: number;
  /** Its best run that got everyone home. */
  finish: Finish | null;
  /** Happy with what they have. The round is over once every team is. */
  done: boolean;
}

export interface RoundRecord {
  puzzle: string;
  teams: { members: string[]; points: number }[];
}

export interface State {
  settings: Settings;
  seed: number;
  calm: boolean;
  phase: Phase;
  endsAt: number | null;
  /** From 1. */
  round: number;
  players: Player[];
  puzzle: Puzzle;
  teams: Team[];
  /** Whether the answer is on show, once the round is over. */
  answer: boolean;
  history: RoundRecord[];
}

/** For getting everyone home in the fewest turns, without a bump on the way. */
export const FULL_MARKS = 10;
/** The least a team gets for getting everyone home. */
export const HOME_POINTS = 4;
/** Bumps cost a point each, up to this many. */
export const BUMP_COST = 3;

export const pointsFor = (turns: number, best: number, bumps: number) =>
  Math.max(HOME_POINTS, FULL_MARKS - (turns - best) - Math.min(BUMP_COST, bumps));

/** What a team's round is worth so far. Without a finish, it's a point for each block they got home together. */
export const pointsOf = (t: Team) => t.finish?.points ?? Math.min(HOME_POINTS - 1, t.most);

export const playerOf = (s: State, id: string) => s.players.find((p) => p.id === id);
export const teamOf = (s: State, id: string) => s.teams.find((t) => t.members.includes(id));

/** Points so far, with the round being played. */
export function totalOf(s: State, p: Player): number {
  const team = s.phase === "play" ? teamOf(s, p.id) : undefined;
  return p.total + (team ? pointsOf(team) : 0);
}

/** Whether someone may change a block's route: it's theirs, or nobody's, or its owner isn't doing anything. */
export function mayPlan(s: State, t: Team, player: string, block: number): boolean {
  const owner = t.owners[block];
  if (owner === undefined) return false;
  if (owner === null || owner === player) return true;
  const o = playerOf(s, owner);
  return !o || o.away || o.idle;
}

/** The finished teams, best first: most points, then fewest turns, then whoever got there first. */
export const finishers = (s: State) =>
  s.teams.filter((t) => t.finish).sort((a, b) => b.finish!.points - a.finish!.points || a.finish!.turns - b.finish!.turns || a.finish!.at - b.finish!.at); // prettier-ignore
