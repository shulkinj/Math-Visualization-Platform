import { judge, missingFrom, placesOf, solve, squaresOf, startOf, type Crossing, type Filled } from "./logic";
import { nameOf, show, write } from "./write";

/** Hints for where the student is, the most useful first. */
export function hintsFor(grid: Crossing, filled: Filled): string[] {
  const [family] = solve(grid);
  const { parts, total } = family;
  const answer = startOf(grid).map((n) => (n === undefined ? n : null)) as (number | null | undefined)[];
  squaresOf(grid).forEach((cell, i) => (answer[cell] = family.filled[i]));
  if (filled.every((n, cell) => n === answer[cell])) return [];

  const first: string[] = [];
  const verdicts = judge(grid, filled);
  const wrong = verdicts.indexOf("false");
  const twice = verdicts.indexOf("twice");
  const misplaced = filled.findIndex((n, cell) => n != null && n !== answer[cell]);
  if (wrong >= 0) {
    const s = grid.statements[wrong];
    first.push(`Look at ${nameOf(grid, s).toLowerCase()} again: ${write(grid, s, filled)}. Is it true?`);
  } else if (twice >= 0) {
    first.push(`${write(grid, grid.statements[twice], filled)} is there twice. The four facts are all different.`);
  } else if (misplaced >= 0) {
    const [row, column] = [Math.floor(misplaced / grid.cols) + 1, (misplaced % grid.cols) + 1];
    first.push(
      `Look at the ${show(filled[misplaced])} in row ${row}, column ${column} again. Does it fit everything it's part of?`,
    );
  }

  const missing = missingFrom(grid, family);
  const [a, b] = parts.map(show);
  const part = parts.find((p) => grid.given.includes(p));
  if (missing === "part")
    first.push(
      `The signs show that ${show(total)} is the total, and ${show(part)} is one of its parts. How do you find the other part?`,
    );
  else if (missing === "total")
    first.push(`The signs show that ${a} and ${b} are both parts. How do you find the total?`);
  else
    first.push(
      `All three numbers are showing: ${a}, ${b} and ${show(total)}. Look at the signs. Which squares have to hold the total?`,
    );
  if (missing) first.push(`The third number is ${show(missing === "total" ? total : parts.find((p) => p !== part))}.`);

  // The statement with the least left to do, but something.
  const left = (i: number) => placesOf(grid, grid.statements[i]).filter((p) => filled[p] !== answer[p]).length;
  const next = grid.statements
    .map((_, i) => i)
    .filter(left)
    .reduce((x, y) => (left(y) < left(x) ? y : x));
  return [...first, `${nameOf(grid, grid.statements[next])} is ${write(grid, grid.statements[next], answer)}.`];
}
