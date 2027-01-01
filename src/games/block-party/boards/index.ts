/**
 * The board library, by how many blocks students plan and by difficulty. Add one here and the tests prove its `best`
 * and hold it to `check.ts`.
 */
import type { Board } from "../board";
import { CLOCKWORK } from "./clockwork";
import { CONVOY_3 } from "./convoy3";
import { CONVOY_4 } from "./convoy4";

export const DIFFICULTIES = ["easy", "medium", "hard"] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

/** A board with its secret: students mustn't be sent these two before the round is over. */
export interface Puzzle extends Board {
  /** The fewest turns it can be done in. */
  best: number;
  /** One way to do that, with a route for each block. */
  answer: readonly string[];
}
export type Library = Record<Difficulty, readonly Puzzle[]>;

/** 1 for Clockwork, or a Convoy of 3 or 4. */
export type Blocks = 1 | 3 | 4;
export const LIBRARY: Record<Blocks, Library> = { 1: CLOCKWORK, 3: CONVOY_3, 4: CONVOY_4 };
