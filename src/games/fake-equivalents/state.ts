/** What the game remembers. Everything survives JSON. */
import type { Category, Mistake } from "./bank";
import type { Skill } from "./bots";
import type { Challenge } from "./challenges";
import type { Tamper } from "./disguise";
import type { MechanicId, RoundPlan } from "./schedule";

export type Phase =
  /** A new twist is explained. Only in rounds that have one. */
  | "intro"
  /** The standings before a last round with wagers. */
  | "stakes"
  | "show"
  | "write"
  | "build"
  | "vote"
  | "reveal"
  | "proof"
  | "scores"
  | "debrief"
  | "over";

/** Wrong tries a player gets each round, for fakes that turn out to be true. */
export const TRIES = 3;
/** `liar` is on top of `fool`, for a fake that hits its match-point target. */
export const POINTS = { fool: 2, liar: 1, truth: 3 } as const;
/** The numbers fakes are compared on, and the ones the test tool offers. */
export const RANGE = [-5, 5] as const;

export interface Settings {
  rounds: number;
  writeMs: number;
  voteMs: number;
  podSize: number;
  houseFakes: boolean;
  minOptions: number;
  maxOptions: number;
  tests: number;
  hints: boolean;
  autoAdvance: boolean;
  maxWager: number;
}

/** A prompt chosen for this game, with everything already in the one display style. */
export interface RoundPrompt {
  id: string;
  variable: string;
  expression: string;
  answer: string;
  /** Null for the teacher's own prompts. */
  category: Category | null;
  mistakes: Mistake[];
}

export interface Player {
  id: string;
  name: string;
  teamId?: string;
  bot?: true;
  /** Practice bots only. */
  skill?: Skill;
  /** Counts up from 0 and is never reused. It picks their shape and color. */
  seat: number;
  here: boolean;
  gone?: true;
  /** The first round they play in. */
  since: number;
  score: number;
  /** Votes their fakes got, over the whole game. */
  fooled: number;
  /** Fakes they voted for. */
  wasFooled: number;
  found: number;
  /** Rounds in a row in which they fooled someone. */
  streak: number;
  /** Their fake that fooled the most people. */
  best: { text: string; votes: number } | null;
  /** How many more match-point targets than constraint cards they've been dealt. */
  lead?: number;
  /** They have used their one free swap. */
  swapped?: true;
}

export interface Entry {
  triesLeft: number;
  /** The last fake that was turned away for being true, and how many there were. */
  rejected: { n: number; text: string } | null;
  /** What they've handed in. In a truths round it's a disguise: true, but written another way. */
  fake: string | null;
  /** Whole numbers where the fake matches the truth. */
  agree: number[];
  locked: boolean;
  challenge?: Challenge;
  /** Their fake matches the truth at their target. */
  hit?: boolean;
}

export interface Card {
  text: string;
  /**
   * In a fake round there's one real card among players' fakes and the game's own (house). In a truths round there's
   * one lie among true cards. A true card with no authors is the game's own.
   */
  kind: "real" | "fake" | "house" | "true" | "lie";
  authors: string[];
  /** Where it is in the prompt's list of mistakes, or -1. */
  mistake: number;
  agree: number[];
  /** How the lie was made. */
  tamper?: Tamper;
}

export interface Pod {
  players: string[];
  cards: Card[];
  /** Fakes there was no room for. */
  omitted: { authors: string[]; text: string }[];
}

export interface Ballot {
  card: number | null;
  locked: boolean;
  tests: number[];
  /** Chips bet on the vote, in rounds with wagers. */
  wager?: number;
}

export interface FakeRecord {
  text: string;
  names: string[];
  votes: number;
  mistake: Mistake | null;
  agree: number[];
}

/** One finished round, for the debrief and the download. Nicknames only. */
export interface RoundRecord {
  round: number;
  expression: string;
  answer: string;
  category: Category | null;
  double: boolean;
  votes: number;
  found: number;
  fakes: FakeRecord[];
  /** The game's own fakes that someone fell for. */
  house: { text: string; votes: number }[];
  /** Set for a round of Two Truths and a Lie. `found` then counts votes for the imposter. */
  truths?: {
    /** One for each voting group. */
    lies: { text: string; was: string; say: string }[];
    cards: { text: string; names: string[]; votes: number }[];
  };
}

export interface State {
  settings: Settings;
  phase: Phase;
  endsAt: number | null;
  round: number;
  prompts: RoundPrompt[];
  players: Player[];
  entries: Record<string, Entry>;
  pods: Pod[];
  ballots: Record<string, Ballot>;
  /** Which beat of the reveal everyone has reached. */
  beat: number;
  /** Points from the round just revealed, by player. */
  gains: Record<string, number>;
  history: RoundRecord[];
  calm: boolean;
  /** Which twists are on in each round. */
  plan: RoundPlan[];
  /** For dealing challenges and for the bots, so they don't depend on when things happen. */
  seed: number;
  /** When each practice bot will act next. */
  wake: Record<string, number>;
}

export const promptOf = (s: State): RoundPrompt => s.prompts[s.round - 1];
export const planOf = (s: State): RoundPlan => s.plan[s.round - 1];
export const isTruths = (s: State) => planOf(s).kind === "truths";
/** The card voters are looking for. */
export const isTarget = (card: Card) => card.kind === "real" || card.kind === "lie";
/** Twists explained before this player came. */
export const missedBy = (s: State, p: Player): MechanicId[] =>
  p.since >= s.round && p.since > 1 ? s.plan.slice(0, p.since - 1).flatMap((r) => r.intros) : [];
/** The last round counts double. */
export const isDouble = (s: State) => s.round === s.settings.rounds;
export const playerOf = (s: State, id: string) => s.players.find((p) => p.id === id);
export const present = (s: State) => s.players.filter((p) => !p.gone);
/** Those with a part in this round. */
export const inRound = (s: State) => s.players.filter((p) => !p.gone && s.entries[p.id]);
export const podOf = (s: State, id: string) => s.pods.find((p) => p.players.includes(id));
export const sameTeam = (a?: Player, b?: Player) => !!a && !!b && a.teamId !== undefined && a.teamId === b.teamId;

/** Out of tries counts as finished: whatever fake they have is the one they keep. */
export const doneWriting = (s: State, id: string) => !!s.entries[id]?.locked || s.entries[id]?.triesLeft === 0;
export const doneVoting = (s: State, id: string) => !!s.ballots[id]?.locked;

/** Whose card is it, as far as this player's vote goes? Null means they may vote for it. */
export function flagFor(s: State, id: string, card: Card): "yours" | "teammate" | null {
  if (card.authors.includes(id)) return "yours";
  const me = playerOf(s, id);
  return card.authors.some((a) => sameTeam(playerOf(s, a), me)) ? "teammate" : null;
}

/** Votes for a card, in seat order so the order says nothing about who was first. */
export const votersOf = (s: State, pod: Pod, card: number) =>
  pod.players
    .flatMap((id) => (s.ballots[id]?.card === card ? (playerOf(s, id) ?? []) : []))
    .filter((p) => !p.gone)
    .sort((a, b) => a.seat - b.seat);
