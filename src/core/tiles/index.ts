/**
 * Algebra tiles engine: symbolic lengths, polynomials, exact snapping, and
 * arrangement checks that hold for any x. Pure TypeScript, no React.
 * See README.md in this folder.
 */
export type { Basis, Counts, Len, Pos, Sym, Tile, TileKind, TileSystem } from "./types";
export * as L from "./len";
export * as P from "./poly";
export type { Poly } from "./poly";
export {
  KINDS,
  X_TILES,
  XY_TILES,
  canRotate,
  displaySizes,
  displayValue,
  kindOf,
  makeTile,
  nearSizes,
  newTileId,
  sampleSizes,
  sizeOf,
  tileSize,
  withDisplay,
} from "./system";
export {
  analyze,
  findFreeSpot,
  snapPosition,
  stepPosition,
  type Analysis,
  type Anchors,
  type Bbox,
  type Direction,
  type Dragged,
  type SnapOptions,
} from "./layout";
export { settle } from "./settle";
export { findRectangles, type Rectangle } from "./search";
export { checkLevel, countTiles, countsEqual, remaining, sameRectangle, type TileLevel } from "./puzzles";
export { parseExample, parseExamples, type ParseExampleResult, type TileExample } from "./parse";
