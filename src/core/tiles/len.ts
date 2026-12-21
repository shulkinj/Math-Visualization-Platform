import type { Basis, Len, Sym } from "./types";

/** Drops zero coefficients so equal lengths have equal keys. */
export function len(coefs: Record<Sym, number> = {}): Len {
  const out: Record<Sym, number> = {};
  for (const [s, c] of Object.entries(coefs)) if (c !== 0) out[s] = c;
  return out;
}

export const ZERO: Len = {};
/** The length of one symbol: lenOf("x") is x. */
export const lenOf = (s: Sym, k = 1): Len => len({ [s]: k });

export function add(a: Len, b: Len): Len {
  const out: Record<Sym, number> = { ...a };
  for (const [s, c] of Object.entries(b)) out[s] = (out[s] ?? 0) + c;
  return len(out);
}

export const scale = (a: Len, k: number): Len => len(Object.fromEntries(Object.entries(a).map(([s, c]) => [s, c * k])));

export const sub = (a: Len, b: Len): Len => add(a, scale(b, -1));

/** The length as a number, with each symbol replaced by its size ("1" is always 1). */
export function evaluate(a: Len, sizes: Readonly<Record<Sym, number>>): number {
  let v = 0;
  for (const [s, c] of Object.entries(a)) v += c * (s === "1" ? 1 : (sizes[s] ?? NaN));
  return v;
}

export function equal(a: Len, b: Len): boolean {
  const ka = Object.keys(a).filter((k) => a[k] !== 0);
  const kb = Object.keys(b).filter((k) => b[k] !== 0);
  return ka.length === kb.length && ka.every((k) => a[k] === b[k]);
}

export const isZero = (a: Len) => Object.values(a).every((c) => c === 0);

/** Symbols in basis order, then any others alphabetically, unit last. */
export function symOrder(syms: Iterable<Sym>, basis: Basis = []): Sym[] {
  const rank = (s: Sym) => (s === "1" ? Infinity : basis.includes(s) ? basis.indexOf(s) : basis.length);
  return [...syms].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
}

/** TeX, e.g. "x+2", "2x+1", "x-3", "x+y". */
export function toTex(a: Len, basis?: Basis): string {
  const syms = symOrder(
    Object.keys(a).filter((s) => a[s] !== 0),
    basis,
  );
  if (syms.length === 0) return "0";
  return syms
    .map((s, i) => {
      const c = a[s];
      const mag = Math.abs(c);
      const body = s === "1" ? String(mag) : `${mag === 1 ? "" : mag}${s}`;
      return c < 0 ? `-${body}` : i === 0 ? body : `+${body}`;
    })
    .join("");
}

/** How many terms a length has: x+2 has 2, 3 has 1. */
export const termCount = (a: Len) => Object.values(a).filter((c) => c !== 0).length;

/**
 * TeX for a product of two lengths: "(x+2)(x+3)", "2(x+2)", "(x+2)^2", "x(x+3)".
 * Single-term factors go first, without parentheses.
 */
export function productTex(a: Len, b: Len, basis?: Basis): string {
  if (equal(a, b)) return termCount(a) > 1 ? `(${toTex(a, basis)})^2` : `${toTex(a, basis)}^2`;
  const [p, q] = termCount(a) <= termCount(b) ? [a, b] : [b, a];
  const wrap = (l: Len) => (termCount(l) > 1 ? `(${toTex(l, basis)})` : toTex(l, basis));
  if (termCount(p) === 1 && termCount(q) === 1) return `${toTex(p, basis)} \\cdot ${toTex(q, basis)}`;
  return `${wrap(p)}${wrap(q)}`;
}

/** A length as its pieces in order, for drawing: 2x+1 → ["x", "x", "1"]. Negative terms are left out. */
export const pieces = (a: Len, basis?: Basis): Sym[] =>
  symOrder(
    Object.keys(a).filter((s) => a[s] > 0),
    basis,
  ).flatMap((s) => Array<Sym>(a[s]).fill(s));
