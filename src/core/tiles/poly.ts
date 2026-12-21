import { symOrder } from "./len";
import type { Basis, Counts, Len, Sym, Tile, TileSystem } from "./types";

/**
 * A tiny multivariate polynomial: monomial key → coefficient. A monomial key
 * is its symbols sorted and joined by "*", with "" for the constant:
 * {"x*x": 1, "x": 5, "": 6} is x² + 5x + 6.
 */
export type Poly = Readonly<Record<string, number>>;

const clean = (p: Record<string, number>): Poly => Object.fromEntries(Object.entries(p).filter(([, c]) => c !== 0));

const monoKey = (syms: Sym[]) =>
  syms
    .filter((s) => s !== "1")
    .sort()
    .join("*");

export function add(a: Poly, b: Poly): Poly {
  const out: Record<string, number> = { ...a };
  for (const [k, c] of Object.entries(b)) out[k] = (out[k] ?? 0) + c;
  return clean(out);
}

export const scale = (a: Poly, k: number): Poly =>
  clean(Object.fromEntries(Object.entries(a).map(([m, c]) => [m, c * k])));

export const sub = (a: Poly, b: Poly): Poly => add(a, scale(b, -1));

export function equal(a: Poly, b: Poly): boolean {
  const d = sub(a, b);
  return Object.keys(d).length === 0;
}

export const isZero = (a: Poly) => Object.keys(clean({ ...a })).length === 0;

/** A length as a (degree ≤ 1) polynomial. */
export const fromLen = (l: Len): Poly =>
  clean(Object.fromEntries(Object.entries(l).map(([s, c]) => [monoKey([s]), c])));

/** The area of a rectangle with sides a and b. */
export function multiply(a: Len, b: Len): Poly {
  const out: Record<string, number> = {};
  for (const [sa, ca] of Object.entries(a))
    for (const [sb, cb] of Object.entries(b)) {
      const k = monoKey([sa, sb]);
      out[k] = (out[k] ?? 0) + ca * cb;
    }
  return clean(out);
}

/** The area monomial of one tile kind. */
export function kindArea(system: TileSystem, kindId: string): Poly {
  const k = system.kinds.find((t) => t.id === kindId);
  if (!k) throw new Error(`Unknown tile kind "${kindId}"`);
  return { [monoKey([k.w, k.h])]: 1 };
}

/** Total (signed) area of some tiles. */
export const fromTiles = (tiles: readonly Tile[], system: TileSystem): Poly =>
  tiles.reduce<Poly>((p, t) => add(p, scale(kindArea(system, t.kind), t.sign)), {});

/** Total area of a collection given as counts per kind. */
export const fromCounts = (counts: Counts, system: TileSystem): Poly =>
  Object.entries(counts).reduce<Poly>((p, [k, n]) => (n ? add(p, scale(kindArea(system, k), n)) : p), {});

function monoTex(key: string, basis: Basis): string {
  if (key === "") return "";
  const syms = key.split("*");
  return symOrder(new Set(syms), basis)
    .map((s) => {
      const n = syms.filter((t) => t === s).length;
      return n === 1 ? s : `${s}^${n}`;
    })
    .join("");
}

/** Monomials sorted by degree (highest first), then by basis order: x², xy, y², x, y, 1. */
export function terms(p: Poly, basis: Basis = []): [string, number][] {
  const rank = (key: string) =>
    key === "" ? [] : key.split("*").map((s) => (basis.includes(s) ? basis.indexOf(s) : basis.length));
  return Object.entries(p)
    .filter(([, c]) => c !== 0)
    .sort(([a], [b]) => {
      const ra = rank(a);
      const rb = rank(b);
      if (ra.length !== rb.length) return rb.length - ra.length;
      for (let i = 0; i < ra.length; i++) if (ra[i] !== rb[i]) return ra[i] - rb[i];
      return 0;
    });
}

/** TeX, e.g. "x^2+5x+6", "x^2+3xy+2y^2". Coefficients of 1 are left out. */
export function toTex(p: Poly, basis: Basis = []): string {
  const ts = terms(p, basis);
  if (ts.length === 0) return "0";
  return ts
    .map(([key, c], i) => {
      const mag = Math.abs(c);
      const mono = monoTex(key, basis);
      const body = mono === "" ? String(mag) : `${mag === 1 ? "" : mag}${mono}`;
      return c < 0 ? `-${body}` : i === 0 ? body : `+${body}`;
    })
    .join("");
}
