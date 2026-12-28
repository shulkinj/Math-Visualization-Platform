/** One answer to a question in a walk-through. All the words are TexText: math goes between $…$. */
export interface WalkOption {
  label: string;
  correct: boolean;
  /** Shown when it's chosen. For a wrong one, a nudge and not the answer. */
  feedback: string;
}

/** A question about the puzzle, for `Walkthrough` in components/puzzles. */
export interface WalkStep {
  prompt: string;
  options: readonly WalkOption[];
  /** Why the right answer must be true, shown once it's chosen. */
  why: string;
}

/** What's wrong with a question, or null if it's fine. For an activity's tests. */
export function walkProblem({ prompt, options, why }: WalkStep): string | null {
  if (!prompt || !why) return "needs a question and a reason";
  if (options.length < 2) return "needs at least two answers";
  if (options.filter((o) => o.correct).length !== 1) return "needs exactly one right answer";
  if (new Set(options.map((o) => o.label)).size !== options.length) return "offers the same answer twice";
  return options.every((o) => o.label && o.feedback) ? null : "has an answer without words";
}
