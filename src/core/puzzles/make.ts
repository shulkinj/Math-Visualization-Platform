/** How to look for a puzzle's answers, one piece at a time. */
export interface Search<T> {
  /** The most pieces an answer can have. */
  most: number;
  /**
   * What could come next. Leave out whatever the rules already forbid: that's what makes a search fast. Offer each
   * answer in one order only, or it's counted twice: when choosing a group of numbers, offer only later ones.
   */
  choices(soFar: readonly T[]): Iterable<T>;
  /** Whether the pieces so far are a whole answer. The search still goes on from there, in case a longer one starts the same way. */
  isAnswer(soFar: readonly T[]): boolean;
}

/** The answers to a puzzle, in the order they're found. It stops at two, which is enough to know there isn't just one. */
export function findAnswers<T>({ most, choices, isAnswer }: Search<T>, limit = 2): T[][] {
  const found: T[][] = [];
  const soFar: T[] = [];
  const go = () => {
    if (isAnswer(soFar)) {
      found.push([...soFar]);
      if (found.length >= limit) return;
    }
    if (soFar.length >= most) return;
    for (const next of choices(soFar)) {
      soFar.push(next);
      go();
      soFar.pop();
      if (found.length >= limit) return;
    }
  };
  go();
  return found;
}

export interface Maker<P, A> {
  /** Builds a finished puzzle, then hides its answer. Null if it didn't work out. */
  build(): P | null;
  /** The puzzle's answers, stopping at two. `findAnswers` does this. It sees only what a student sees. */
  solve(puzzle: P): readonly A[];
  /** The level check: whether it's as hard as its level should be. */
  fits(puzzle: P, answers: readonly A[]): boolean;
  /** How many answers it should have. Only a level about whether there is an answer should ask for 0. */
  answers?: 0 | 1;
}

/** One try at a puzzle. Null if it has the wrong number of answers or doesn't fit, so `drawDistinct` tries again. */
export function tryPuzzle<P, A>({ build, solve, fits, answers = 1 }: Maker<P, A>): P | null {
  const puzzle = build();
  if (puzzle === null) return null;
  const found = solve(puzzle);
  return found.length === answers && fits(puzzle, found) ? puzzle : null;
}
