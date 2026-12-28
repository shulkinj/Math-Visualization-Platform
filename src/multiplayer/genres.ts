import type { TopicName } from "../core/topics";

/**
 * The kinds of game there are, as the filters on the Play page, in this order. A game's meta.ts names the ones that
 * fit, best first. Add a line here when a new game is none of these. One with no games isn't shown.
 */
export const GENRES = [
  /** Plan ahead and claim ground. */
  { name: "Strategy", color: "Algebra" },
  /** Take aim at a target or a rival. */
  { name: "Battle", color: "Calculus" },
  /** Fool the others without being fooled. */
  { name: "Bluffing", color: "Arithmetic" },
  /** Work out what's hidden from clues. */
  { name: "Deduction", color: "Linear Algebra" },
  /** Find the way through. */
  { name: "Puzzle", color: "Arithmetic" },
  /** Everyone plays at once, and it's fun to watch. */
  { name: "Party", color: "Linear Algebra" },
] as const satisfies readonly {
  name: string;
  /** The subject whose color, hill and sky it borrows. */
  color: TopicName;
}[];

export type GenreName = (typeof GENRES)[number]["name"];
