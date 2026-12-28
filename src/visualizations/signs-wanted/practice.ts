import { pick, shuffle, streamFor } from "../../core/math/random";
import { definePractice, drawDistinct, type SkillId } from "../../core/practice";
import { tryPuzzle } from "../../core/puzzles";
import {
  circlesIn,
  isTrue,
  judge,
  linesOf,
  openLines,
  sidesOf,
  signsFor,
  signsIn,
  solve,
  totals,
  type Grid,
  type Line,
  type Sign,
} from "./logic";
import { lineName, write } from "./write";

/** The sign in each circle, along each row in turn: "+==-". */
export interface SignsResponse {
  signs: string;
}

interface Level {
  size: 2 | 3;
  from: number;
  to: number;
  /** How many lines may have more than one answer by themselves. */
  open: [least: number, most: number];
  times?: true;
}
const LEVELS: Record<number, Level> = {
  // With + and -, "at most one" would leave a single answer for every puzzle: + = above = -.
  1: { size: 2, from: 1, to: 20, open: [0, 2] },
  2: { size: 2, from: 1, to: 100, open: [2, 4] },
  3: { size: 3, from: 1, to: 20, open: [2, 4] },
  4: { size: 2, from: 1, to: 100, open: [1, 4], times: true },
  5: { size: 2, from: -60, to: 60, open: [2, 4], times: true },
};
/** The numbers students know their times tables for. */
const MOST_FACTOR = 12;

const between = (rand: () => number, from: number, to: number) => from + Math.floor(rand() * (to - from + 1));
const isTimes = (s: Sign) => s === "x" || s === "/";

/** Two numbers multiplied or divided, and what they make. Only × and ÷ with four circles, so there's one sign. */
function product(rand: () => number, sign: Sign, { from }: Level): number[] {
  const factor = () => between(rand, 2, MOST_FACTOR) * (from < 0 && rand() < 0.5 ? -1 : 1);
  const [a, b] = [factor(), factor()];
  return sign === "x" ? [a, b, a * b] : [a * b, a, b];
}

/** Numbers that make a line of signs true, or null if none turned up. */
function numbersFor(rand: () => number, signs: readonly Sign[], level: Level): number[] | null {
  const { from, to } = level;
  const fine = (n: number) => n !== 0 && n >= from && n <= to;
  for (let tries = 0; tries < 60; tries++) {
    let numbers: number[];
    const times = signs.find(isTimes);
    if (times) {
      const [a, b, made] = product(rand, times, level);
      numbers = signs[0] === "=" ? [made, a, b] : [a, b, made];
    } else {
      // All but the last by chance, and then the one that makes both sides the same.
      numbers = signs.map(() => between(rand, from, to));
      const [left, right] = sidesOf([...numbers, 0], signs)!;
      const last = signs.at(-1);
      numbers.push(last === "=" ? left.amount : (left.amount - right.amount) * (last === "+" ? 1 : -1));
    }
    // Not even partway along a side: 3 − 5 + 4 goes below zero.
    const sides = sidesOf(numbers, signs)!;
    if (numbers.every(fine) && sides.every((s) => totals(s.numbers, s.signs).every(fine))) return numbers;
  }
  return null;
}

function build(rand: () => number, level: Level): Grid | null {
  const { size, times } = level;
  const each = Array.from({ length: size }, (_, i) => i);
  const equals = shuffle(rand, each);
  const others = signsFor(level).filter((s) => s !== "=");
  const signs = each.flatMap((r) => each.map((c) => (equals[r] === c ? "=" : pick(rand, others))));
  if (times && !signs.some(isTimes)) return null;
  const rows = each.map((r) =>
    numbersFor(
      rand,
      each.map((c) => signs[r * size + c]),
      level,
    ),
  );
  const columns = each.map((c) =>
    numbersFor(
      rand,
      each.map((r) => signs[r * size + c]),
      level,
    ),
  );
  if (rows.includes(null) || columns.includes(null)) return null;
  return { rows: rows as number[][], columns: columns as number[][], ...(times && { times: true }) };
}

/** What makes a puzzle as hard as its level. */
function fits(grid: Grid, { from, open: [least, most] }: Level): boolean {
  if (from < 0 && linesOf(grid).filter((l) => l.numbers.some((n) => n < 0)).length < 3) return false;
  const open = openLines(grid).length;
  return open >= least && open <= most;
}

/** Whether a line would be true if one side, x − y, were y − x. */
function isBackward(numbers: readonly number[], signs: readonly Sign[]): boolean {
  const sides = sidesOf(numbers, signs);
  if (!sides || sides[0].amount === sides[1].amount) return false;
  return sides[0].amount === -sides[1].amount && sides.some((s) => s.signs.length === 1 && s.signs[0] === "-");
}

/** A name for what went wrong, if it has one, and the line that shows it. */
function mistakeIn(lines: readonly Line[], signs: readonly Sign[]): { mistake?: string; line: Line } {
  const equals = (l: Line) => signsIn(l, signs).filter((s) => s === "=").length;
  // Two in one line often leave another with none, so two is the one to say.
  const two = lines.find((l) => equals(l) > 1);
  if (two) return { mistake: "two-equal-signs", line: two };
  const none = lines.find((l) => equals(l) === 0);
  if (none) return { mistake: "no-equal-sign", line: none };
  const backward = lines.find((l) => isBackward(l.numbers, signsIn(l, signs)));
  if (backward) return { mistake: "subtracted-backward", line: backward };
  const wrong = lines.filter((l) => !isTrue(l.numbers, signsIn(l, signs)));
  // Every row crosses every column.
  const crossed = wrong.find((w) => lines.some((l) => l.isRow !== w.isRow && !wrong.includes(l)));
  return crossed ? { mistake: "crossing-line-is-wrong", line: crossed } : { line: wrong[0] };
}

const skillsFor = ({ rows, columns, times }: Grid): SkillId[] => {
  if (!times) return ["facts.equal-sign", "facts.add-subtract"];
  return [...rows, ...columns].flat().some((n) => n < 0)
    ? ["facts.equal-sign", "int.add-subtract", "int.multiply-divide"]
    : ["facts.equal-sign", "facts.add-subtract", "facts.multiply-divide"];
};

export default definePractice<Grid, SignsResponse>({
  skills: [
    "facts.equal-sign",
    "facts.add-subtract",
    "facts.multiply-divide",
    "int.add-subtract",
    "int.multiply-divide",
  ],
  levels: [
    { id: 1, label: "Up to 20" },
    { id: 2, label: "Up to 100" },
    { id: 3, label: "Nine circles" },
    { id: 4, label: "Times and divide" },
    { id: 5, label: "Below zero" },
  ],
  tries: null,
  mistakes: {
    "crossing-line-is-wrong": {
      teacher: "Got a line right, but not a line that crosses it",
      student: "Some lines work, but not every line that crosses them. Read each row across and each column down.",
    },
    "two-equal-signs": {
      teacher: "Put two = signs in one line",
      student: "One of your lines has two = signs. Each line has exactly one.",
    },
    "no-equal-sign": {
      teacher: "Left a line without an = sign",
      student: "One of your lines has no = sign. Each line has exactly one.",
    },
    "subtracted-backward": {
      teacher: "Took away in the wrong order",
      student: "Watch the order when you take away. 2 − 6 isn't the same as 6 − 2.",
    },
  },

  generate({ seed, level, count }) {
    const rand = streamFor(`signs-wanted-${level}`, seed);
    const rules = LEVELS[level];
    return drawDistinct(count, () =>
      tryPuzzle({ build: () => build(rand, rules), solve, fits: (grid) => fits(grid, rules) }),
    );
  },

  parseResponse(raw) {
    const { signs } = (raw ?? {}) as Record<string, unknown>;
    return typeof signs === "string" && /^(?:[-+x/=]{4}|[-+x/=]{9})$/.test(signs) ? { signs } : null;
  },

  check(grid, response) {
    const skills = skillsFor(grid);
    const signs = [...response.signs] as Sign[];
    const allowed = signsFor(grid);
    // The page can't send these.
    if (signs.length !== circlesIn(grid) || signs.some((s) => !allowed.includes(s))) return { skills, correct: false };
    const right = judge(grid, signs);
    const count = right.filter(Boolean).length;
    const detail = `${count} of ${right.length} lines right`;
    if (count === right.length) return { skills, correct: true, detail };
    const { mistake, line } = mistakeIn(linesOf(grid), signs);
    return {
      skills,
      correct: false,
      ...(mistake && { mistake }),
      detail: `${detail}. ${lineName(line)}: ${write(line.numbers, signsIn(line, signs))}`,
    };
  },

  // Four circles take at least 5 clicks, and nine take 10.
  quick: ({ rows, columns, times }, correct) => {
    if (rows.length === 3) return correct ? 25 : 8;
    if (!correct) return 4;
    return times ? 12 : [...rows, ...columns].flat().some((n) => n > 20) ? 10 : 8;
  },
  describe: ({ rows, columns }) => {
    const list = (lines: number[][]) => lines.map((n) => write(n)).join(" / ");
    return `Across ${list(rows)}. Down ${list(columns)}`;
  },
});
