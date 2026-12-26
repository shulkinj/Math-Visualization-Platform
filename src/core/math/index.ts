/**
 * Shared exact math for visualizations and games. Pure TypeScript, no React.
 *
 * `expression` (typed formulas) is left out on purpose: it pulls in mathjs, which is large.
 * Import "core/math/expression" directly in the few modules that need it.
 */
export * from "./rational";
export * as P from "./poly";
export type { Poly } from "./poly";
export * from "./line";
export * from "./random";
export * from "./equation";
export * from "./direction";
export * from "./halfplane";
export * from "./placement";
