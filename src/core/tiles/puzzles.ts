import { equal as lenEqual } from "./len";
import { findRectangles, type Rectangle } from "./search";
import type { Counts, Tile, TileSystem } from "./types";

/** A tile puzzle: make a rectangle from exactly these tiles, or show it can't be done. */
export interface TileLevel {
  counts: Counts;
  /** One expected rectangle, or null when it's impossible. */
  answer: Rectangle | null;
  /** A short line shown with the level. */
  note: string;
}

/** Tiles on the board per kind. */
export function countTiles(tiles: readonly Tile[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const t of tiles) out[t.kind] = (out[t.kind] ?? 0) + 1;
  return out;
}

export function countsEqual(a: Counts, b: Counts): boolean {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  return [...keys].every((k) => (a[k] ?? 0) === (b[k] ?? 0));
}

/** What's left in the pool once some tiles are on the board (never below 0). */
export function remaining(pool: Counts, tiles: readonly Tile[]): Record<string, number> {
  const used = countTiles(tiles);
  return Object.fromEntries(Object.entries(pool).map(([k, n]) => [k, Math.max(0, n - (used[k] ?? 0))]));
}

/** Same rectangle, in either orientation. */
export const sameRectangle = (a: Rectangle, b: Rectangle) =>
  (lenEqual(a.w, b.w) && lenEqual(a.h, b.h)) || (lenEqual(a.w, b.h) && lenEqual(a.h, b.w));

/** True if the level's stated answer (or impossibility) agrees with a full search. */
export function checkLevel(level: TileLevel, system: TileSystem, maxCoef = 6): boolean {
  const found = findRectangles(level.counts, system, maxCoef);
  return level.answer === null ? found.length === 0 : found.some((r) => sameRectangle(r, level.answer!));
}
