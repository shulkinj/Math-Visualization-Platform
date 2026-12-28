import { definePracticeExamples } from "../../core/practice";
import type { Grid } from "./logic";
import practice from "./practice";

/*
 * practice.ts works out each side and searches circle by circle. This never works out a side. With three numbers it
 * uses the related fact that undoes the sign, with four it moves everything to one side, and it puts whole rows together.
 */
const RELATED: Record<string, (a: number, b: number, c: number) => boolean> = {
  "=+": (a, b, c) => a - b === c,
  "=-": (a, b, c) => a + c === b,
  "=x": (a, b, c) => a / b === c,
  "=/": (a, b, c) => a * c === b,
  "+=": (a, b, c) => c - a === b,
  "-=": (a, b, c) => b + c === a,
  "x=": (a, b, c) => c / b === a,
  "/=": (a, b, c) => b * c === a,
};

/** Every line of signs with one =. */
const oneEqual = (length: number, others: readonly string[]): string[] => {
  const all = (n: number): string[] => (n ? all(n - 1).flatMap((s) => ["=", ...others].map((o) => s + o)) : [""]);
  return all(length).filter((s) => s.split("=").length === 2);
};
const LINES = { 2: oneEqual(2, ["+", "-"]), 3: oneEqual(3, ["+", "-"]), times: oneEqual(2, ["+", "-", "x", "/"]) };
const linesFor = ({ rows, times }: Grid) => (times ? LINES.times : LINES[rows.length as 2 | 3]);

function works(n: readonly number[], signs: string): boolean {
  if (n.length === 3) return RELATED[signs](n[0], n[1], n[2]);
  let total = n[0];
  let side = 1;
  [...signs].forEach((s, i) => {
    if (s === "=") side = -1;
    total += n[i + 1] * (s === "=" ? -1 : s === "+" ? side : -side);
  });
  return total === 0;
}

const down = (rows: readonly string[]) => rows.map((_, c) => rows.map((r) => r[c]).join(""));

/** Puts a line of signs in every row, from those offered for each. */
const together = (offered: readonly string[][]): string[][] =>
  offered.reduce<string[][]>((all, row) => all.flatMap((rows) => row.map((r) => [...rows, r])), [[]]);

const answers = (grid: Grid) =>
  together(grid.rows.map((n) => linesFor(grid).filter((s) => works(n, s)))).filter((rows) =>
    down(rows).every((s, c) => s.split("=").length === 2 && works(grid.columns[c], s)),
  );

/** Taking the first from the second instead makes it true. */
function backward(n: readonly number[], s: string): boolean {
  if (works(n, s)) return false;
  if (n.length === 3) return (s === "-=" && n[1] - n[0] === n[2]) || (s === "=-" && n[2] - n[1] === n[0]);
  if (s[1] !== "=") return false;
  const right = s[2] === "+" ? n[2] + n[3] : n[2] - n[3];
  const left = s[0] === "+" ? n[0] + n[1] : n[0] - n[1];
  return (s[0] === "-" && n[1] - n[0] === right) || (s[2] === "-" && n[3] - n[2] === left);
}

const RULES: Record<number, { size: number; from: number; to: number; open: [number, number] }> = {
  1: { size: 2, from: 1, to: 20, open: [0, 2] },
  2: { size: 2, from: 1, to: 100, open: [2, 4] },
  3: { size: 3, from: 1, to: 20, open: [2, 4] },
  4: { size: 2, from: 1, to: 100, open: [1, 4] },
  5: { size: 2, from: -60, to: 60, open: [2, 4] },
};

export default definePracticeExamples(practice, {
  solve: (grid) => ({ signs: answers(grid)[0].join("") }),

  wrong(grid) {
    const [right] = answers(grid);
    const top = right[0];
    const first = (row: string) => ({ signs: [row, ...right.slice(1)].join("") });
    const found = new Map<string | null, string>();
    const all = linesFor(grid);
    // Fillings with one = in each line. Three kinds are possible, and most puzzles have them all.
    search: for (const a of all)
      for (const b of all)
        for (const c of grid.rows.length === 3 ? all.slice(0, 5) : [""]) {
          const rows = c ? [a, b, c] : [a, b];
          const columns = down(rows);
          if (columns.some((s) => s.split("=").length !== 2)) continue;
          const lines = [...rows.map((s, r) => [grid.rows[r], s]), ...columns.map((s, i) => [grid.columns[i], s])];
          const ok = lines.map(([n, s]) => works(n as number[], s as string));
          if (!ok.includes(false)) continue;
          const [across, along] = [ok.slice(0, rows.length), ok.slice(rows.length)];
          const kind = lines.some(([n, s]) => backward(n as number[], s as string))
            ? "subtracted-backward"
            : (across.includes(true) && along.includes(false)) || (along.includes(true) && across.includes(false))
              ? "crossing-line-is-wrong"
              : null;
          if (!found.has(kind)) found.set(kind, rows.join(""));
          if (found.size === 3) break search;
        }
    return [
      { response: first(top.replace(/[^=]/, "=")), mistake: "two-equal-signs" },
      { response: first(top.replace("=", "+")), mistake: "no-equal-sign" },
      { response: { signs: "=".repeat(top.length ** 2) }, mistake: "two-equal-signs" },
      { response: { signs: "=".repeat(top.length === 2 ? 9 : 4) }, mistake: null },
      ...[...found].map(([mistake, signs]) => ({ response: { signs }, mistake })),
    ];
  },

  misfit(grid, level) {
    const { size, from, to, open } = RULES[level];
    const lines = [...grid.rows, ...grid.columns];
    if (grid.rows.length !== size || grid.columns.length !== size) return "the wrong size";
    if (lines.some((n) => n.length !== size + 1)) return "a line of the wrong length";
    if (!!grid.times !== level >= 4) return "offers the wrong signs";
    if (lines.flat().some((n) => !Number.isInteger(n) || n === 0 || n < from || n > to)) return "a number out of range";
    const found = answers(grid);
    if (found.length !== 1) return `${found.length} answers`;
    const ways = lines.filter((n) => linesFor(grid).filter((s) => works(n, s)).length > 1).length;
    if (ways < open[0] || ways > open[1]) return `${ways} lines with more than one answer`;
    if (level >= 4 && !/[x/]/.test(found[0].join(""))) return "no × or ÷";
    if (level === 5 && lines.filter((n) => Math.min(...n) < 0).length < 3) return "hardly goes below zero";
    return null;
  },
});
