import { factsIn, GROUPS, isFull, isTimes, isTrue, LAST, lastGroup, show, type Draft, type Sums } from "./logic";

/** Hints for where the student is, the most useful first. Each is about one group. */
export function hintsFor(puzzle: Sums, facts: readonly Draft[]): string[] {
  const true4 = puzzle.groups.map((numbers, g) => {
    const f = facts[g];
    return isFull(f) && isTrue(numbers, f, puzzle.times);
  });
  const wrong = true4.findIndex((ok, g) => !ok && isFull(facts[g]));
  if (wrong >= 0) {
    const numbers = puzzle.groups[wrong];
    const [, a, b] = facts[wrong].map((i) => show(numbers[i!]));
    const sign = isTimes(puzzle, wrong) ? "×" : "+";
    return [`Look at group ${wrong + 1} again. What is ${a} ${sign} ${b}?`, ...waysIn(numbers, wrong, puzzle)];
  }
  const open = true4.indexOf(false);
  const g = open < 0 ? LAST : open;
  // The four are right by now, so none of these is missing.
  const numbers = g < GROUPS ? puzzle.groups[g] : (lastGroup(puzzle, facts) as number[]);
  const last = facts[LAST];
  if (g === LAST && isFull(last) && isTrue(numbers, last)) return [];
  return waysIn(numbers, g, puzzle);
}

function waysIn(numbers: readonly number[], g: number, puzzle: Sums): string[] {
  const times = isTimes(puzzle, g);
  const [fact] = factsIn(numbers, times);
  const name = g === LAST ? "the last group" : `group ${g + 1}`;
  const first = numbers.some((n) => n < 0)
    ? `In ${name}, adding a negative number goes down. So even the smallest number could be the answer.`
    : `In ${name}, the two smallest numbers can't be the answer. Do you see why?`;
  const second = times
    ? `In ${name}, pick a larger number and divide it by a smaller one. Is what you get in the group too?`
    : `In ${name}, pick a number and find how far it is from each of the others. Is one of those distances in the group too?`;
  return [first, second, `In ${name}, the answer is ${show(numbers[fact[0]])}.`];
}
