import { findAnswers } from "../../core/puzzles";

export interface Grid {
  /** The numbers in each row of circles: before, between and after them. */
  rows: number[][];
  /** The same for each column. They share the rows' circles, but not their numbers. */
  columns: number[][];
  /** × and ÷ can be used too. */
  times?: true;
}

/** How signs are stored. `SIGNS` in strings.ts has what they look like. */
export type Sign = "+" | "-" | "x" | "/" | "=";
export type Draft = readonly (Sign | null)[];

export const signsFor = ({ times }: { times?: true }): Sign[] => (times ? ["+", "-", "x", "/", "="] : ["+", "-", "="]);

/** Circles are numbered along each row in turn. */
export const circlesIn = ({ rows }: Grid) => rows.length ** 2;

export interface Line {
  /** Its place among all the lines: rows first, then columns. */
  id: number;
  isRow: boolean;
  /** Its place among the rows, or among the columns. */
  at: number;
  numbers: readonly number[];
  circles: number[];
}

export function linesOf({ rows, columns }: Grid): Line[] {
  const size = rows.length;
  const each = Array.from({ length: size }, (_, i) => i);
  return [
    ...rows.map((numbers, r) => ({ id: r, isRow: true, at: r, numbers, circles: each.map((c) => r * size + c) })),
    ...columns.map((numbers, c) => ({
      id: size + c,
      isRow: false,
      at: c,
      numbers,
      circles: each.map((r) => r * size + c),
    })),
  ];
}

export const signsIn = <T>(line: Line, signs: ArrayLike<T>): T[] => line.circles.map((c) => signs[c]);

function apply(a: number, sign: Sign, b: number): number {
  if (sign === "+") return a + b;
  if (sign === "-") return a - b;
  return sign === "x" ? a * b : a / b;
}

/** What a side comes to after each of its signs in turn. Only its last total is the side's amount. */
export function totals(numbers: readonly number[], signs: readonly Sign[]): number[] {
  const all = [numbers[0]];
  signs.forEach((s, i) => all.push(apply(all[i], s, numbers[i + 1])));
  return all;
}

export interface Side {
  numbers: readonly number[];
  signs: readonly Sign[];
  amount: number;
}

/** The two sides of a line. Null unless it has exactly one =. */
export function sidesOf(numbers: readonly number[], signs: readonly (Sign | null)[]): [Side, Side] | null {
  if (signs.includes(null) || signs.filter((s) => s === "=").length !== 1) return null;
  const at = signs.indexOf("=");
  const side = (from: number, to: number): Side => {
    const part = { numbers: numbers.slice(from, to + 1), signs: signs.slice(from, to) as Sign[] };
    return { ...part, amount: totals(part.numbers, part.signs).at(-1)! };
  };
  return [side(0, at), side(at + 1, numbers.length - 1)];
}

/** Whether a line reads as a true equation, with exactly one =. */
export function isTrue(numbers: readonly number[], signs: readonly (Sign | null)[]): boolean {
  const sides = sidesOf(numbers, signs);
  return !!sides && sides[0].amount === sides[1].amount;
}

/** The ways to finish a line by itself, keeping the signs it has. */
export function waysIn(numbers: readonly number[], signs: readonly Sign[], sofar: Draft = []): Sign[][] {
  let ways: Sign[][] = [[]];
  for (let i = 0; i < numbers.length - 1; i++) {
    const here = sofar[i] ? [sofar[i]!] : signs;
    ways = ways.flatMap((way) => here.filter((s) => s !== "=" || !way.includes("=")).map((s) => [...way, s]));
  }
  return ways.filter((way) => isTrue(numbers, way));
}

/** The lines with more than one answer by themselves. */
export const openLines = (grid: Grid) => linesOf(grid).filter((l) => waysIn(l.numbers, signsFor(grid)).length > 1);

/** The ways to fill every circle, stopping at two. */
export function solve(grid: Grid): Sign[][] {
  const lines = linesOf(grid);
  const all = signsFor(grid);
  const count = circlesIn(grid);
  const through = Array.from({ length: count }, (_, c) => lines.filter((l) => l.circles.includes(c)));
  return findAnswers<Sign>({
    most: count,
    choices: (soFar) => {
      const circle = soFar.length;
      return all.filter((sign) => {
        const next = [...soFar, sign];
        return through[circle].every((line) => {
          const here = signsIn<Sign | undefined>(line, next).filter((s) => s !== undefined);
          if (line.circles.at(-1) === circle) return isTrue(line.numbers, here);
          return here.filter((s) => s === "=").length < 2;
        });
      });
    },
    isAnswer: (soFar) => soFar.length === count,
  });
}

/** Which lines are right. Null for one that isn't full yet. */
export const judge = (grid: Grid, signs: Draft): (boolean | null)[] =>
  linesOf(grid).map((l) => {
    const here = signsIn(l, signs);
    return here.includes(null) ? null : isTrue(l.numbers, here);
  });

/** The largest number in a link, either side of zero. */
const MOST = 100;

/** A puzzle in a share link, such as "+ 4,10,14/2,6,4/7,4,11/9,16,7": rows, then columns. "x" allows × and ÷. */
export const writePuzzle = ({ rows, columns, times }: Grid) =>
  `${times ? "x" : "+"} ${[...rows, ...columns].map((n) => n.join(",")).join("/")}`;

/** Reads a puzzle from a share link, which anyone can edit. Null unless it makes sense and has exactly one answer. */
export function readPuzzle(text: string): Grid | null {
  if (!/^[+x] -?\d{1,3}(,-?\d{1,3}){2,3}(\/-?\d{1,3}(,-?\d{1,3}){2,3}){3,5}$/.test(text)) return null;
  const times = text[0] === "x";
  const lines = text
    .slice(2)
    .split("/")
    .map((l) => l.split(",").map(Number));
  const size = lines.length / 2;
  if (size !== 2 && (size !== 3 || times)) return null;
  // -0 === 0, so this catches both.
  if (lines.some((l) => l.length !== size + 1 || l.some((n) => n === 0 || Math.abs(n) > MOST))) return null;
  const grid: Grid = { rows: lines.slice(0, size), columns: lines.slice(size), ...(times && { times: true }) };
  return solve(grid).length === 1 ? grid : null;
}
