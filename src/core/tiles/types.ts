/**
 * Algebra tiles, as data. Every length and position is symbolic (a `Len` such
 * as x + 2), never a float, so an arrangement either works for every x or it
 * doesn't, and we can tell which.
 */

/** A symbol a side can measure: "x", "y", or "1" for the unit. */
export type Sym = string;

/** Ordered symbols, unit last: ["x", "1"] or ["x", "y", "1"]. */
export type Basis = readonly Sym[];

/** A symbolic length: integer coefficients per symbol. {x: 1, "1": 2} is x + 2. Missing keys are 0. */
export type Len = Readonly<Record<Sym, number>>;

/** Exact position of a tile's top-left corner, measured from the board origin (y grows downward). */
export interface Pos {
  x: Len;
  y: Len;
}

export interface TileKind {
  id: string;
  /** Width symbol when not rotated. */
  w: Sym;
  /** Height symbol when not rotated. */
  h: Sym;
  /** TeX for the tile's area, e.g. "x^2". */
  label: string;
}

export interface Tile {
  id: string;
  /** A TileKind id. */
  kind: string;
  pos: Pos;
  /** Swaps width and height. */
  rotated: boolean;
  /** -1 for a negative tile. The v1 UI only makes positive tiles. */
  sign: 1 | -1;
}

/** How many tiles of each kind, keyed by kind id, e.g. {x2: 1, x: 5, "1": 6}. */
export type Counts = Readonly<Record<string, number>>;

export interface TileSystem {
  basis: Basis;
  kinds: readonly TileKind[];
  /** On-screen size of each non-unit symbol, in unit squares ("1" is always 1). */
  display: Readonly<Record<Sym, number>>;
  /**
   * Extra sizes to test arrangements at, one array per non-unit symbol, all the
   * same length: sample i uses samples[s][i] for every s. An arrangement counts
   * only if it works at every sample, i.e. for any x, not just the one drawn.
   */
  samples: Readonly<Record<Sym, readonly number[]>>;
}
