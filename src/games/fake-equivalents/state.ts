/** What the game remembers. Everything survives JSON. */
import type { Category, Mistake } from "./bank";

export type Phase = "show" | "write" | "build" | "vote" | "reveal" | "proof" | "scores" | "debrief" | "over";

/** Wrong tries a player gets each round, for fakes that turn out to be true. */
export const TRIES = 3;
export const POINTS = { fool: 2, truth: 3 } as const;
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
}

export interface Entry {
  triesLeft: number;
  /** The last fake that was turned away for being true, and how many there were. */
  rejected: { n: number; text: string } | null;
  fake: string | null;
  /** Whole numbers where the fake matches the truth. */
  agree: number[];
  locked: boolean;
}

export interface Card {
  text: string;
  kind: "real" | "fake" | "house";
  authors: string[];
  /** Where it is in the prompt's list of mistakes, or -1. */
  mistake: number;
  agree: number[];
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
}

export const promptOf = (s: State): RoundPrompt => s.prompts[s.round - 1];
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

export function roundGains(s: State): Record<string, number> {
  const times = isDouble(s) ? 2 : 1;
  const gains: Record<string, number> = {};
  const give = (id: string, points: number) => (gains[id] = (gains[id] ?? 0) + points * times);
  for (const pod of s.pods)
    pod.cards.forEach((card, i) => {
      const voters = votersOf(s, pod, i);
      if (card.kind === "real") for (const v of voters) give(v.id, POINTS.truth);
      else for (const a of card.authors) give(a, POINTS.fool * voters.length);
    });
  return gains;
}
