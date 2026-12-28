import { findAnswers } from "../../core/puzzles";

export interface Sums {
  /** The first four groups. Their answers make the fifth, so it isn't stored. */
  groups: number[][];
  /** The four groups hide a product. The fifth always hides a sum. */
  times?: true;
}

/** Places in a group: the number that's made, then the two that make it. */
export type Fact = [made: number, first: number, second: number];
/** A fact still being filled in. */
export type Draft = [number | null, number | null, number | null];

export const GROUPS = 4;
export const LAST = GROUPS;
/** Numbers in every group, so each is a diamond. */
export const NUMBERS = 4;
export const EMPTY: Draft = [null, null, null];

export const make = (a: number, b: number, times = false) => (times ? a * b : a + b);
export const isFull = (draft: Draft): draft is Fact => !draft.includes(null);
/** Whether a group hides a product. */
export const isTimes = (puzzle: Sums, group: number) => !!puzzle.times && group < LAST;

/** Whether two different numbers of the group make the one they're said to. */
export function isTrue(numbers: readonly number[], [made, a, b]: Fact, times = false): boolean {
  return a !== b && made !== a && made !== b && make(numbers[a], numbers[b], times) === numbers[made];
}

/** Every fact in a group, each pair once. */
export function factsIn(numbers: readonly number[], times = false): Fact[] {
  const facts: Fact[] = [];
  for (let a = 0; a < numbers.length; a++)
    for (let b = a + 1; b < numbers.length; b++)
      for (let made = 0; made < numbers.length; made++)
        if (isTrue(numbers, [made, a, b], times)) facts.push([made, a, b]);
  return facts;
}

/** The last group, given what was found in the others. Null where nothing is yet. */
export const lastGroup = ({ groups }: Sums, facts: readonly Draft[]) =>
  groups.map((numbers, g) => {
    const made = facts[g]?.[0] ?? null;
    return made === null ? null : numbers[made];
  });

/** The ways to finish the puzzle, stopping at two: a fact for each group. */
export const solve = (puzzle: Sums) =>
  findAnswers<Fact>({
    most: GROUPS + 1,
    choices: (soFar) =>
      soFar.length < GROUPS
        ? factsIn(puzzle.groups[soFar.length], puzzle.times)
        : factsIn(lastGroup(puzzle, soFar) as number[]),
    isAnswer: (soFar) => soFar.length === GROUPS + 1,
  });

/** Which groups are right. The last one can only be once the others are. */
export function rightGroups(puzzle: Sums, facts: readonly Fact[]): boolean[] {
  const right = puzzle.groups.map((numbers, g) => isTrue(numbers, facts[g], puzzle.times));
  return [...right, right.every(Boolean) && isTrue(lastGroup(puzzle, facts) as number[], facts[LAST])];
}

/** A number with a real minus sign. */
export const show = (n: number) => String(n).replace("-", "−");

/** A puzzle in a share link, such as "+ 14,4,8,6/6,7,3,1/3,9,1,10/8,17,12,5". An "x" at the start means products. */
export const writePuzzle = ({ groups, times }: Sums) =>
  `${times ? "x" : "+"} ${groups.map((g) => g.join(",")).join("/")}`;

/** Reads a puzzle from a share link, which anyone can edit. Null unless it makes sense and has exactly one answer. */
export function readPuzzle(text: string): Sums | null {
  if (!/^[+x] -?\d{1,2}(,-?\d{1,2}){3}(\/-?\d{1,2}(,-?\d{1,2}){3}){3}$/.test(text)) return null;
  const groups = text
    .slice(2)
    .split("/")
    .map((g) => g.split(",").map(Number));
  // -0 isn't 0 to everyone, so this catches both.
  if (groups.some((g) => new Set(g).size !== g.length || g.some((n) => n === 0))) return null;
  const puzzle: Sums = { groups, ...(text[0] === "x" && { times: true }) };
  return solve(puzzle).length === 1 ? puzzle : null;
}
