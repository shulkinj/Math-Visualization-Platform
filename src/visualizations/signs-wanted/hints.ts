import { linesOf, signsFor, signsIn, solve, waysIn, type Draft, type Grid, type Line } from "./logic";
import { lineName, write } from "./write";

const PLACES = ["first", "second", "third"];

/** Hints for where the student is, the most useful first. Each is about one line. */
export function hintsFor(grid: Grid, signs: Draft): string[] {
  const [answer] = solve(grid);
  const lines = linesOf(grid);
  const wrong = (l: Line) => l.circles.some((c) => signs[c] !== null && signs[c] !== answer[c]);
  const isFull = (l: Line) => !signsIn(l, signs).includes(null);
  if (signs.every((s, c) => s === answer[c])) return [];

  const first: string[] = [];
  const two = lines.find((l) => signsIn(l, signs).filter((s) => s === "=").length > 1);
  const none = lines.find((l) => isFull(l) && !signsIn(l, signs).includes("="));
  const full = lines.filter((l) => isFull(l) && wrong(l));
  const untrue = full.find(
    (l) => !waysIn(l.numbers, signsFor(grid)).some((w) => w.join() === signsIn(l, signs).join()),
  );
  if (two) first.push(`${lineName(two)} has two = signs. Each line needs exactly one.`);
  else if (none) first.push(`${lineName(none)} has no = sign. Each line needs exactly one.`);
  else if (untrue)
    first.push(
      `Look at ${name(untrue)} again: ${write(untrue.numbers, signsIn(untrue, signs))}. Are both sides the same amount?`,
    );
  else if (full[0])
    first.push(`${lineName(full[0])} works, but it has another answer too. Which one fits the lines that cross it?`);

  // A line that isn't right yet, the one with the fewest answers first.
  const ways = (l: Line) => waysIn(l.numbers, signsFor(grid)).length;
  const next = lines
    .filter((l) => l.circles.some((c) => signs[c] !== answer[c]))
    .reduce((best, l) => (ways(l) < ways(best) ? l : best));
  const right = signsIn(next, answer);
  return [
    ...first,
    ways(next) === 1
      ? `Only one way of filling ${name(next)} works. Can you find it?`
      : `There are ${ways(next)} ways to fill ${name(next)}. Which one fits the lines that cross it?`,
    `In ${name(next)}, = goes in the ${PLACES[right.indexOf("=")]} circle.`,
    `${lineName(next)} is ${write(next.numbers, right)}.`,
  ];
}

const name = (line: Line) => lineName(line).toLowerCase();
