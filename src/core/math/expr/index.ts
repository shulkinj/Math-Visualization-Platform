/**
 * Typed expressions in one letter, with exact arithmetic. Pure TypeScript, no React and no mathjs.
 * Import it as "core/math/expr"; core/math/index.ts leaves it out because some names would clash.
 */
export {
  add,
  agreementPoints,
  div,
  equivalent,
  evaluate,
  fromPoly,
  mul,
  neg,
  num,
  pow,
  sub,
  toPoly,
  variable,
  type Expr,
} from "./ast";
export { MAX_LENGTH, mustParse, parseExpr, type Parsed, type ParseOptions } from "./parse";
export { addP, equalP, eqQ, evalP, ExprError, negQ, q, qText, scaleP, toNumber, type Q, type QPoly } from "./q";
export { render, renderMarked, type Rendered } from "./render";
