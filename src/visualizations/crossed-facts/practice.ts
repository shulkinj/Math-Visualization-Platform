import { pick, shuffle, streamFor } from "../../core/math/random";
import { definePractice, drawDistinct, type SkillId } from "../../core/practice";
import { tryPuzzle, wholeNumbers } from "../../core/puzzles";
import {
  countNumbers,
  emptyOf,
  fillIn,
  isClear,
  isLaidOut,
  isSolved,
  joins,
  judge,
  missingFrom,
  MOST,
  MOST_SIDE,
  placesOf,
  solve,
  squaresOf,
  startOf,
  work,
  wrongWay,
  type Crossing,
  type Family,
  type Sign,
  type Statement,
} from "./logic";
import { nameOf, write } from "./write";

/** The number in each empty square, along each row in turn. */
export interface FactsResponse {
  numbers: number[];
}

interface Level {
  family: (rand: () => number) => Family;
  /** Squares filled in, and how many of the three numbers are among them. */
  showing: number;
  numbers: 2 | 3;
  times?: true;
  /** How often a statement starts with its answer. */
  first?: number;
}

const between = (rand: () => number, from: number, to: number) => from + Math.floor(rand() * (to - from + 1));

/** Two parts of a total, neither smaller than `least`. */
const split = (from: number, to: number, least: number) => (rand: () => number) => {
  const total = between(rand, from, to);
  const part = between(rand, least, total - least);
  return { parts: [part, total - part], total } as Family;
};
const LEVELS: Record<number, Level> = {
  1: { family: split(6, 20, 2), showing: 5, numbers: 3 },
  2: { family: split(21, 100, 3), showing: 4, numbers: 2 },
  3: { family: split(101, 999, 12), showing: 3, numbers: 2, first: 1 / 3 },
  4: {
    family: (rand) => {
      const [a, b] = [between(rand, 2, 12), between(rand, 2, 12)];
      return { parts: [a, b], total: a * b };
    },
    showing: 4,
    numbers: 2,
    times: true,
  },
  5: {
    family: (rand) => {
      const parts: [number, number] = [between(rand, -20, -1), between(rand, -20, 20)];
      return { parts: rand() < 0.5 ? parts : [parts[1], parts[0]], total: parts[0] + parts[1] };
    },
    showing: 3,
    numbers: 2,
  },
};

/** Lays the four facts on the grid one at a time, each sharing a square with the ones before it. */
function layOut(rand: () => number, { parts: [a, b], total }: Family, { times, first = 0 }: Level) {
  const [join, undo]: Sign[] = times ? ["x", "/"] : ["+", "-"];
  const facts = shuffle(rand, [
    { sign: join, read: [a, b, total] },
    { sign: join, read: [b, a, total] },
    { sign: undo, read: [total, a, b] },
    { sign: undo, read: [total, b, a] },
  ]);
  const grid = { cols: MOST_SIDE, statements: [] as Statement[] };
  const held: (number | undefined)[] = Array.from({ length: MOST_SIDE ** 2 }, () => undefined);
  for (const { sign, read } of facts) {
    const answerFirst = rand() < first;
    const choices = held.flatMap((_, at) =>
      [false, true].flatMap((down) => {
        const s: Statement = { at, ...(down && { down: true }), sign, ...(answerFirst && { first: true }) };
        if (!isLaidOut({ ...grid, statements: [...grid.statements, s] })) return [];
        return placesOf(grid, s).every((p, i) => held[p] === undefined || held[p] === read[i]) ? [s] : [];
      }),
    );
    if (!choices.length) return null;
    const s = pick(rand, choices);
    grid.statements.push(s);
    placesOf(grid, s).forEach((p, i) => (held[p] = read[i]));
  }
  return { statements: grid.statements, held };
}

/** Takes away the rows and columns nothing is in. */
function trim(statements: Statement[], held: (number | undefined)[]) {
  const cells = squaresOf({ cols: MOST_SIDE, statements });
  const columns = cells.map((c) => c % MOST_SIDE);
  const [left, top] = [Math.min(...columns), Math.floor(cells[0] / MOST_SIDE)];
  const cols = Math.max(...columns) - left + 1;
  const move = (cell: number) => (Math.floor(cell / MOST_SIDE) - top) * cols + (cell % MOST_SIDE) - left;
  return {
    cols,
    // Across and then down, so the order says nothing about how it was made.
    statements: statements.map((s) => ({ ...s, at: move(s.at) })).sort((a, b) => +!!a.down - +!!b.down || a.at - b.at),
    numbers: cells.map((c) => held[c]!),
  };
}

/** The three numbers, and two or three tempting ones. */
function trayFor(rand: () => number, grid: Crossing, family: Family, below: boolean): number[] {
  const { parts, total } = family;
  const [a, b] = parts;
  const right = [a, b, total];
  const near = shuffle(rand, [
    ...right.flatMap((n) => [n + 1, n - 1]),
    ...(Math.abs(total) > 20 ? right.flatMap((n) => [n + 10, n - 10]) : []),
  ]);
  const signs = below
    ? shuffle(
        rand,
        right.map((n) => -n),
      )
    : [];
  const tempting = [
    ...wrongWay(grid, family),
    ...shuffle(rand, [a + b, Math.abs(a - b), ...signs.slice(0, 1)]),
    ...signs.slice(1),
    ...near,
  ].filter((n) => !right.includes(n) && n !== 0 && (below || n > 0) && Math.abs(n) <= MOST);
  const count = between(rand, 5, 6);
  return [...new Set([...right, ...tempting])].slice(0, count).sort((x, y) => x - y);
}

function build(rand: () => number, level: Level): Crossing | null {
  const family = level.family(rand);
  const three = [...family.parts, family.total];
  if (!isClear(three, !!level.times)) return null;
  const laid = layOut(rand, family, level);
  if (!laid) return null;
  const { cols, statements, numbers } = trim(laid.statements, laid.held);
  const hidden = level.numbers === 2 ? pick(rand, three) : null;
  const places = numbers.flatMap((n, i) => (n === hidden ? [] : [i]));
  const shown = shuffle(rand, places).slice(0, level.showing);
  const given = numbers.map((n, i) => (shown.includes(i) ? n : null));
  if (new Set(shown.map((i) => numbers[i])).size !== level.numbers) return null;
  const grid = { cols, statements, given, tray: [] };
  return {
    ...grid,
    tray: trayFor(
      rand,
      grid,
      family,
      three.some((n) => n < 0),
    ),
  };
}

/** A name for what went wrong, if it has one, and the statement that shows it. */
function mistakeIn(grid: Crossing, numbers: readonly number[]): { mistake?: string; at?: number } {
  const filled = fillIn(grid, numbers);
  const [family] = solve(grid);
  const verdicts = judge(grid, filled);
  const wrong = verdicts.findIndex((v) => v !== "right");
  const at = wrong < 0 ? undefined : wrong;
  if (wrongWay(grid, family).some((n) => numbers.includes(n)))
    return { mistake: missingFrom(grid, family) === "part" ? "joined-to-find-a-part" : "undid-to-find-the-total", at };
  if (countNumbers(filled) > 3) return { mistake: "used-a-fourth-number", at };
  const backward = grid.statements.findIndex((s, i) => {
    if (joins(s.sign) || verdicts[i] !== "false") return false;
    const [left, right, answer] = placesOf(grid, s).map((p) => filled[p] as number);
    return work(right, s.sign, left) === answer;
  });
  if (backward >= 0) return { mistake: "took-away-backward", at: backward };
  const twice = verdicts.indexOf("twice");
  return twice >= 0 ? { mistake: "wrote-a-fact-twice", at: twice } : { at };
}

const isTimes = (grid: Crossing) => grid.statements.some((s) => s.sign === "x");

function skillsFor(grid: Crossing): SkillId[] {
  const [{ parts, total }] = solve(grid);
  const three = [...parts, total];
  if (isTimes(grid)) return ["facts.families", "facts.multiply-divide"];
  if (three.some((n) => n < 0)) return ["facts.families", "int.add-subtract"];
  return ["facts.families", total > 100 ? "facts.add-subtract-1000" : "facts.add-subtract"];
}

export default definePractice<Crossing, FactsResponse>({
  skills: [
    "facts.families",
    "facts.add-subtract",
    "facts.add-subtract-1000",
    "facts.multiply-divide",
    "int.add-subtract",
  ],
  levels: [
    { id: 1, label: "All three showing" },
    { id: 2, label: "Find the third" },
    { id: 3, label: "Fewer clues" },
    { id: 4, label: "Times and divide" },
    { id: 5, label: "Below zero" },
  ],
  tries: null,
  mistakes: {
    "joined-to-find-a-part": {
      teacher: "Added (or multiplied) when a part was missing",
      student: "The total is already showing, so the missing number is one of its parts. How do you find a part?",
    },
    "undid-to-find-the-total": {
      teacher: "Subtracted (or divided) when the total was missing",
      student: "Both parts are already showing, so the missing number is the total. How do you find a total?",
    },
    "used-a-fourth-number": {
      teacher: "Used a fourth number",
      student: "There are more than three different numbers. The whole puzzle uses exactly three.",
    },
    "wrote-a-fact-twice": {
      teacher: "Wrote the same fact twice",
      student: "One fact is there twice. Each statement has to be a different one.",
    },
    "took-away-backward": {
      teacher: "Took away (or divided) in the wrong order",
      student: "Watch the order of a statement with − or ÷. It starts with the total.",
    },
  },

  generate({ seed, level, count }) {
    const rand = streamFor(`crossed-facts-${level}`, seed);
    const rules = LEVELS[level];
    return drawDistinct(count, () => tryPuzzle({ build: () => build(rand, rules), solve, fits: () => true }));
  },

  parseResponse(raw) {
    const { numbers } = (raw ?? {}) as Record<string, unknown>;
    const read = wholeNumbers(numbers, { most: 9, from: -MOST, to: MOST });
    return read && { numbers: read };
  },

  check(grid, { numbers }) {
    const skills = skillsFor(grid);
    // The page can't send this.
    if (numbers.length !== emptyOf(grid).length) return { skills, correct: false };
    const filled = fillIn(grid, numbers);
    const count = judge(grid, filled).filter((v) => v === "right").length;
    const detail = `${count} of 4 facts right`;
    if (isSolved(grid, filled)) return { skills, correct: true, detail };
    const { mistake, at } = mistakeIn(grid, numbers);
    const shown =
      at === undefined ? "" : `. ${nameOf(grid, grid.statements[at])}: ${write(grid, grid.statements[at], filled)}`;
    return { skills, correct: false, ...(mistake && { mistake }), detail: detail + shown };
  },

  // At least 5 clicks, and usually 6.
  quick(grid, correct) {
    if (!correct) return 4;
    const [skill] = skillsFor(grid).slice(1);
    if (skill === "facts.add-subtract-1000") return 14;
    if (skill === "int.add-subtract") return 10;
    return missingFrom(grid, solve(grid)[0]) ? 8 : 6;
  },
  describe: (grid) => grid.statements.map((s) => write(grid, s, startOf(grid))).join(" / "),
});
