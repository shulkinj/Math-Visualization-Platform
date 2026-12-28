import type { PracticeMode } from "../practice";

/** The three ways to practice a number puzzle, easiest first. Ids are stored with students' work, so never rename one. */
export type PuzzleMode = "help" | "own" | "spot";

const LABELS: Record<PuzzleMode, string> = {
  help: "With help",
  own: "On your own",
  spot: "Spot the mistake",
};
const ORDER = ["help", "own", "spot"] as const;

/** `modes` for practice.ts, given what students do in each. */
export const puzzleModes = (about: Record<PuzzleMode, string>): PracticeMode[] =>
  ORDER.map((id) => ({ id, label: LABELS[id], about: about[id] }));

/** The mode `generate` was asked for, or the first if there's no such mode. */
export const puzzleModeOf = (asked?: string): PuzzleMode => ORDER.find((id) => id === asked) ?? "help";
