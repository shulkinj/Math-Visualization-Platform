import type { PracticeMode } from "../practice";

/**
 * The two ways to practice a number puzzle that has Spot the mistake. Most puzzles have only one way, and leave `modes`
 * out: docs/PUZZLES.md says which. Ids are stored with students' work, so never rename one.
 */
export type PuzzleMode = "solve" | "spot";

/** `modes` for practice.ts, given what students do in each. */
export const puzzleModes = (about: Record<PuzzleMode, string>): PracticeMode[] => [
  { id: "solve", label: "Solve it", about: about.solve },
  { id: "spot", label: "Spot the mistake", about: about.spot },
];

/** The mode `generate` was asked for, or the first if there's no such mode. */
export const puzzleModeOf = (asked?: string): PuzzleMode => (asked === "spot" ? "spot" : "solve");
