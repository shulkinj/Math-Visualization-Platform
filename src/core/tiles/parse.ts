import { len } from "./len";
import type { Counts, Len } from "./types";

/** A typed-in example: a collection of tiles (a polynomial) or a rectangle to fill (a product of two sides). */
export type TileExample =
  { kind: "poly"; counts: Counts; src: string } | { kind: "product"; w: Len; h: Len; src: string };

export type ParseExampleResult = ({ ok: true } & TileExample) | { ok: false; error: string; src: string };

/** ax + b with whole, non-negative a and b, e.g. "2x+1", "x", "3". Null if it isn't one. */
function parseLinear(s: string): { x: number; c: number } | null {
  if (!s) return null;
  let x = 0;
  let c = 0;
  for (const part of s.split("+")) {
    const m = /^(\d*)(x?)$/.exec(part);
    if (!m || (m[1] === "" && m[2] === "")) return null;
    const k = m[1] === "" ? 1 : Number(m[1]);
    if (m[2]) x += k;
    else c += k;
  }
  return { x, c };
}

/** "x^2+5x+6", "2x²+x", "3x+6". */
function parsePoly(s: string): Counts | null {
  const counts: Record<string, number> = { x2: 0, x: 0, "1": 0 };
  for (const part of s.split("+")) {
    const m = /^(\d*)(x\^2|x)?$/.exec(part);
    if (!m || (m[1] === "" && !m[2])) return null;
    const k = m[1] === "" ? 1 : Number(m[1]);
    counts[m[2] === "x^2" ? "x2" : m[2] === "x" ? "x" : "1"] += k;
  }
  return counts;
}

/** "(x+2)(x+3)", "(2x+1)(x+2)", "2(x+3)", "x(x+4)", "(x+3)^2". */
function parseProduct(s: string): [Len, Len] | null {
  const sq = /^\(([^()]+)\)\^2$/.exec(s);
  const factors: string[] = [];
  if (sq) factors.push(sq[1], sq[1]);
  else {
    const re = /\(([^()]+)\)|(\d*x?)/gy;
    let m: RegExpExecArray | null;
    while (re.lastIndex < s.length && (m = re.exec(s)) && m[0] !== "") factors.push(m[1] ?? m[2]);
    if (re.lastIndex < s.length) return null;
  }
  if (factors.length !== 2) return null;
  const [a, b] = factors.map(parseLinear);
  if (!a || !b || (!a.x && !a.c) || (!b.x && !b.c)) return null;
  return [len({ x: a.x, "1": a.c }), len({ x: b.x, "1": b.c })];
}

/**
 * Reads one example a teacher typed. Polynomials become a pool of tiles;
 * products of two sides become a frame to fill. Coefficients must be whole and
 * not negative (there are no negative tiles yet).
 */
export function parseExample(src: string): ParseExampleResult {
  const s = src.replace(/\s+/g, "").replace(/²/g, "^2").replace(/[·*×]/g, "").toLowerCase();
  if (!s) return { ok: false, error: "it's empty", src };
  if (/-/.test(s)) return { ok: false, error: "negative tiles aren't supported yet", src };
  if (/[^0-9x^()+]/.test(s)) return { ok: false, error: "only x, whole numbers, +, ^2 and brackets work here", src };
  if (s.includes("(")) {
    const p = parseProduct(s);
    return p
      ? { ok: true, kind: "product", w: p[0], h: p[1], src }
      : { ok: false, error: "write a product of two sides, like (x+2)(x+3) or 2(x+1)", src };
  }
  const counts = parsePoly(s);
  if (!counts || !Object.values(counts).some((n) => n > 0))
    return { ok: false, error: "write a sum like x^2+5x+6", src };
  return { ok: true, kind: "poly", counts, src };
}

/** Splits a list of examples on semicolons, commas or new lines and reads each one. */
export const parseExamples = (src: string): ParseExampleResult[] =>
  src
    .split(/[;,\n]/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map(parseExample);
