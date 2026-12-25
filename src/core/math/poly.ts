/** Polynomials in one variable, with exact coefficients. The variable is called n unless you pass another name. */
import { add as addR, eqR, mul as mulR, rat, ratTex, type Rat as Frac } from "./rational";

const F = { make: rat, add: addR, mul: mulR, eq: eqR, toTex: ratTex };

/** Coefficients by power: index 0 is the constant. Never ends in a zero, so zero itself is []. */
export type Poly = readonly Frac[];

export interface Term {
  coef: Frac;
  power: number;
}

const ZERO = F.make(0);
const ONE = F.make(1);

function trim(cs: readonly Frac[]): Poly {
  let end = cs.length;
  while (end > 0 && cs[end - 1].n === 0) end--;
  return cs.slice(0, end);
}

/** poly(1, 3) is 3n+1: whole-number coefficients, constant first. */
export const poly = (...coefs: number[]): Poly => trim(coefs.map((c) => F.make(c)));

/** The variable itself. */
export const N = poly(0, 1);

export const degree = (p: Poly) => Math.max(0, p.length - 1);
export const isConstant = (p: Poly) => p.length <= 1;
export const isOne = (p: Poly) => p.length === 1 && F.eq(p[0], ONE);

export const add = (a: Poly, b: Poly): Poly =>
  trim(Array.from({ length: Math.max(a.length, b.length) }, (_, i) => F.add(a[i] ?? ZERO, b[i] ?? ZERO)));

export function mul(a: Poly, b: Poly): Poly {
  const out: Frac[] = Array.from({ length: a.length + b.length }, () => ZERO);
  a.forEach((x, i) => b.forEach((y, j) => (out[i + j] = F.add(out[i + j], F.mul(x, y)))));
  return trim(out);
}

export const equal = (a: Poly, b: Poly) => a.length === b.length && a.every((c, i) => F.eq(c, b[i]));

export const evaluate = (p: Poly, n: number): Frac => p.reduceRight((acc, c) => F.add(F.mul(acc, F.make(n)), c), ZERO);

/** Like `evaluate`, but with big integers, so it stays exact for any figure number. */
export function evaluateBig(p: Poly, n: number): { num: bigint; den: bigint } {
  const den = p.reduce((d, c) => d * BigInt(c.d), 1n);
  const num = p.reduceRight((acc, c) => acc * BigInt(n) + (BigInt(c.n) * den) / BigInt(c.d), 0n);
  return num % den === 0n ? { num: num / den, den: 1n } : { num, den };
}

/** Nonzero terms, highest power first. */
export const terms = (p: Poly): Term[] =>
  p
    .map((coef, power) => ({ coef, power }))
    .filter((t) => t.coef.n !== 0)
    .reverse();

export function termTex({ coef, power }: Term, variable = "n"): string {
  if (power === 0) return F.toTex(coef);
  const n = power === 1 ? variable : `${variable}^${power}`;
  if (coef.d === 1 && Math.abs(coef.n) === 1) return coef.n < 0 ? `-${n}` : n;
  return F.toTex(coef) + n;
}

/** Terms in the order given: "3n+1", or "3n + 1" when spaced. */
export function joinTerms(ts: readonly Term[], spaced = false, variable = "n"): string {
  if (ts.length === 0) return "0";
  return ts
    .map((t) => termTex(t, variable))
    .reduce((out, t) => {
      const minus = t.startsWith("-");
      const sign = minus ? "-" : "+";
      return out + (spaced ? ` ${sign} ` : sign) + (minus ? t.slice(1) : t);
    });
}

/** Highest power first, no spaces: "3n+1", "n^2+n", "3n-3". */
export const toTex = (p: Poly, variable = "n"): string => joinTerms(terms(p), false, variable);

/**
 * The polynomial of degree <= maxDeg through ALL the points, or null if there isn't one.
 * Also null when there are too few points to pin it down.
 */
export function fit(points: readonly (readonly [n: number, value: number])[], maxDeg: number): Poly | null {
  if (maxDeg < 0 || points.length <= maxDeg) return null;
  let sum: Poly = [];
  points.forEach(([xi, yi], i) => {
    // Lagrange: a polynomial that is yi at xi and 0 at every other point.
    let piece = poly(yi);
    points.forEach(([xj], j) => {
      if (j !== i) piece = mul(piece, [F.make(-xj, xi - xj), F.make(1, xi - xj)]);
    });
    sum = add(sum, piece);
  });
  return degree(sum) <= maxDeg ? sum : null;
}
