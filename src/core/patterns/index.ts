/**
 * Growing dot patterns: exact rules in n, fitted from the way a student groups the dots.
 * Pure TypeScript, no React. See README.md in this folder.
 */
export * as F from "./frac";
export type { Frac } from "./frac";
export * as P from "./poly";
export type { Poly } from "./poly";
export {
  boundsOf,
  dot,
  hasDuplicates,
  keyOf,
  line,
  linksOf,
  neighborOf,
  sameDot,
  type Bounds,
  type Direction,
  type Dot,
  type Figure,
} from "./dots";
export {
  analyzeGrouping,
  issueMessage,
  MIN_FIGURES,
  type Analysis,
  type Bubble,
  type Issue,
  type KindRule,
} from "./grouping";
export { explainEquivalence, exprParts, exprTex, hasProductWithSum, wordParts, words } from "./format";
export { FIGURE_NUMBERS, KIND_IDS, PATTERNS, type ExampleView, type Pattern, type PatternId } from "./patterns";
export {
  decodePattern,
  differenceRows,
  encodePattern,
  FIGURE_COUNT,
  findProblem,
  GRID_SIZE,
  inferTruth,
  MAX_DOTS,
  neverRunsOut,
  type DecodeResult,
  type PatternProblem,
  type Truth,
} from "./authoring";
