/** Dots on a whole-number grid. Columns go right, rows go down. */
export interface Dot {
  readonly col: number;
  readonly row: number;
}

export type Figure = readonly Dot[];

export const dot = (col: number, row: number): Dot => ({ col, row });
export const keyOf = (d: Dot) => `${d.col},${d.row}`;
export const sameDot = (a: Dot, b: Dot) => a.col === b.col && a.row === b.row;
export const hasDuplicates = (dots: Figure) => new Set(dots.map(keyOf)).size !== dots.length;

/** `count` dots in a straight line, starting at (col, row) and stepping by (dc, dr). */
export const line = (col: number, row: number, dc: number, dr: number, count: number): Dot[] =>
  Array.from({ length: count }, (_, i) => dot(col + i * dc, row + i * dr));

export interface Bounds {
  col: number;
  row: number;
  cols: number;
  rows: number;
}

export function boundsOf(dots: Figure): Bounds {
  if (dots.length === 0) return { col: 0, row: 0, cols: 1, rows: 1 };
  const cols = dots.map((d) => d.col);
  const rows = dots.map((d) => d.row);
  const col = Math.min(...cols);
  const row = Math.min(...rows);
  return { col, row, cols: Math.max(...cols) - col + 1, rows: Math.max(...rows) - row + 1 };
}

export type Direction = "left" | "right" | "up" | "down";

/** The dot an arrow key should move to: the closest one that way, preferring dots straight ahead. */
export function neighborOf(dots: Figure, from: Dot, dir: Direction): Dot | null {
  let best: Dot | null = null;
  let bestCost = Infinity;
  for (const d of dots) {
    const dc = d.col - from.col;
    const dr = d.row - from.row;
    const ahead = { left: -dc, right: dc, up: -dr, down: dr }[dir];
    const aside = Math.abs(dir === "left" || dir === "right" ? dr : dc);
    if (ahead <= 0) continue;
    const cost = ahead + 3 * aside;
    if (cost < bestCost) [best, bestCost] = [d, cost];
  }
  return best;
}

/**
 * How to draw one group as a connected blob: `near` pairs touch (sides or corners), and
 * `bridges` are the fewest, shortest extra lines that tie faraway pieces together.
 */
export function linksOf(dots: Figure): { near: [Dot, Dot][]; bridges: [Dot, Dot][] } {
  const near: [Dot, Dot][] = [];
  const far: [Dot, Dot, number][] = [];
  dots.forEach((a, i) =>
    dots.slice(i + 1).forEach((b) => {
      const dc = Math.abs(a.col - b.col);
      const dr = Math.abs(a.row - b.row);
      if (Math.max(dc, dr) <= 1) near.push([a, b]);
      else far.push([a, b, dc * dc + dr * dr]);
    }),
  );
  const piece = new Map(dots.map((d, i) => [keyOf(d), i]));
  const join = (a: Dot, b: Dot): boolean => {
    const from = piece.get(keyOf(a));
    const to = piece.get(keyOf(b));
    if (from === undefined || to === undefined || from === to) return false;
    for (const [k, v] of piece) if (v === from) piece.set(k, to);
    return true;
  };
  for (const [a, b] of near) join(a, b);
  const bridges: [Dot, Dot][] = [];
  for (const [a, b] of far.sort((x, y) => x[2] - y[2])) if (join(a, b)) bridges.push([a, b]);
  return { near, bridges };
}
