/** Patterns made by a student or teacher, stored as short text such as "0010|001020|...". */
import { hasDuplicates, type Figure } from "./dots";
import { degree, evaluateBig, fit, type Poly } from "./poly";

export const GRID_SIZE = 10;
export const FIGURE_COUNT = 4;
export const MAX_DOTS = 40;

/** `figure` is the figure number, starting at 1. */
export type PatternProblem =
  { code: "figure-count" } | { code: "unreadable" | "off-grid" | "empty" | "too-many" | "duplicate"; figure: number };

export type DecodeResult = { ok: true; figures: Figure[] } | { ok: false; problem: PatternProblem };

/** The first thing wrong with a hand-made pattern, or null if it's fine. */
export function findProblem(figures: readonly Figure[]): PatternProblem | null {
  if (figures.length !== FIGURE_COUNT) return { code: "figure-count" };
  const onGrid = (v: number) => Number.isInteger(v) && v >= 0 && v < GRID_SIZE;
  for (const [i, f] of figures.entries()) {
    const figure = i + 1;
    if (f.length === 0) return { code: "empty", figure };
    if (!f.every((d) => onGrid(d.col) && onGrid(d.row))) return { code: "off-grid", figure };
    if (hasDuplicates(f)) return { code: "duplicate", figure };
    if (f.length > MAX_DOTS) return { code: "too-many", figure };
  }
  return null;
}

/** Two digits per dot (column, then row), figures separated by "|". Throws if the pattern isn't valid. */
export function encodePattern(figures: readonly Figure[]): string {
  const problem = findProblem(figures);
  if (problem) throw new RangeError(`Can't encode this pattern: ${problem.code}`);
  return figures
    .map((f) =>
      [...f]
        .sort((a, b) => a.row - b.row || a.col - b.col)
        .map((d) => `${d.col}${d.row}`)
        .join(""),
    )
    .join("|");
}

/** Reads text from a share link, so it trusts nothing. */
export function decodePattern(text: string): DecodeResult {
  const parts = text.trim().split("|");
  if (parts.length !== FIGURE_COUNT) return { ok: false, problem: { code: "figure-count" } };
  const bad = parts.findIndex((p) => !/^(\d\d)*$/.test(p));
  if (bad >= 0) return { ok: false, problem: { code: "unreadable", figure: bad + 1 } };
  const figures = parts.map((p) => (p.match(/\d\d/g) ?? []).map((cr) => ({ col: Number(cr[0]), row: Number(cr[1]) })));
  const problem = findProblem(figures);
  return problem ? { ok: false, problem } : { ok: true, figures };
}

/** How much each count changes, then how much those changes change, and so on. */
export function differenceRows(counts: readonly number[]): number[][] {
  const rows: number[][] = [];
  let row = [...counts];
  while (row.length > 1) {
    const next = row.slice(1).map((v, i) => v - row[i]);
    rows.push(next);
    row = next;
  }
  return rows;
}

export interface Truth {
  kind: "constant" | "linear" | "quadratic";
  poly: Poly;
  differences: number[][];
}

/** The rule behind the four counts, or null if nothing up to n² fits them all. */
export function inferTruth(figures: readonly Figure[]): Truth | null {
  const counts = figures.map((f) => f.length);
  const poly = fit(
    counts.map((c, i) => [i + 1, c] as const),
    2,
  );
  if (!poly) return null;
  return {
    kind: (["constant", "linear", "quadratic"] as const)[degree(poly)],
    poly,
    differences: differenceRows(counts),
  };
}

/** False for a shrinking pattern that would need fewer than zero dots somewhere up to figure `last`. */
export function neverRunsOut(poly: Poly, last: number): boolean {
  for (let n = 1; n <= last; n++) if (evaluateBig(poly, n).num < 0n) return false;
  return true;
}
