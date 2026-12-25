/** Reads the equation of a straight line exactly, however it's written: "y = 3/2x + 10", "3x - 2y = -20", "y - 7 = -(x + 2)". */
import type { Direction, LatticePoint } from "./line";
import { add, div, isZero, lcmInt, mul, neg, rat, fromDecimal, ZERO, type Rat } from "./rational";

/** The line ax + by + c = 0, in whole numbers. Never a = b = 0. */
export type LineCoefficients = readonly [a: number, b: number, c: number];

/** px + qy + r */
type Linear = readonly [p: Rat, q: Rat, r: Rat];

const MAX_LENGTH = 60;
/** Far beyond any line on a board, and small enough that every sum below stays exact. */
const MAX_COEFFICIENT = 1_000_000;

const plus = (a: Linear, b: Linear): Linear => [add(a[0], b[0]), add(a[1], b[1]), add(a[2], b[2])];
const times = (a: Linear, k: Rat): Linear => [mul(a[0], k), mul(a[1], k), mul(a[2], k)];
const isNumber = (a: Linear) => isZero(a[0]) && isZero(a[1]);

class Unreadable extends Error {}

function readSide(text: string): Linear {
  let at = 0;
  const sum = (): Linear => {
    let total = product();
    while (text[at] === "+" || text[at] === "-") {
      const minus = text[at++] === "-";
      const next = product();
      total = plus(total, minus ? times(next, rat(-1)) : next);
    }
    return total;
  };
  // Left to right, so 3/2x means (3/2)x, the way students write it.
  const product = (): Linear => {
    let total = factor();
    while (at < text.length && !"+-)".includes(text[at])) {
      const over = text[at] === "/";
      if (over || text[at] === "*") at++;
      const next = factor();
      if (over) {
        if (!isNumber(next) || isZero(next[2])) throw new Unreadable();
        total = times(total, div(rat(1), next[2]));
      } else if (isNumber(next)) total = times(total, next[2]);
      else if (isNumber(total)) total = times(next, total[2]);
      else throw new Unreadable(); // x times y isn't a line
    }
    return total;
  };
  const factor = (): Linear => {
    const c = text[at];
    if (c === "-" || c === "+") {
      at++;
      return c === "-" ? times(factor(), rat(-1)) : factor();
    }
    if (c === "(") {
      at++;
      const inside = sum();
      if (text[at++] !== ")") throw new Unreadable();
      return inside;
    }
    if (c === "x" || c === "y") {
      at++;
      return c === "x" ? [rat(1), ZERO, ZERO] : [ZERO, rat(1), ZERO];
    }
    const number = /^(\d{1,6}(\.\d{0,4})?|\.\d{1,4})/.exec(text.slice(at))?.[0];
    if (!number || /[\d.]/.test(text[at + number.length] ?? "")) throw new Unreadable();
    at += number.length;
    return [ZERO, ZERO, fromDecimal(number)];
  };
  const side = sum();
  if (at !== text.length) throw new Unreadable();
  return side;
}

/** The line a student typed, or null if it isn't one. */
export function parseLine(raw: string): LineCoefficients | null {
  const text = raw.toLowerCase().replace(/[−–—]/g, "-").replace(/[×·⋅]/g, "*").replace(/÷/g, "/").replace(/\s+/g, "");
  const sides = text.split("=");
  // "1 1/2" would turn into 11/2.
  if (/[\d.]\s+[\d.]/.test(raw)) return null;
  if (text.length > MAX_LENGTH || sides.length !== 2) return null;
  try {
    const [left, right] = sides.map(readSide);
    const all = plus(left, times(right, neg(rat(1))));
    if (isNumber(all)) return null;
    const scale = rat(all.reduce((m, r) => lcmInt(m, r.d), 1));
    const [a, b, c] = all.map((r) => mul(r, scale).n);
    return isLineCoefficients([a, b, c]) ? [a, b, c] : null;
  } catch (e) {
    // Not readable, or numbers too big to stay exact.
    if (e instanceof Unreadable || e instanceof RangeError) return null;
    throw e;
  }
}

export const isLineCoefficients = (raw: unknown): raw is LineCoefficients =>
  Array.isArray(raw) &&
  raw.length === 3 &&
  raw.every((n) => Number.isInteger(n) && Math.abs(n as number) <= MAX_COEFFICIENT) &&
  (raw[0] !== 0 || raw[1] !== 0);

/** Is this the line through `base` in this direction? Any correct form of the equation counts. */
export const describesLine = ([a, b, c]: LineCoefficients, [x, y]: LatticePoint, { rise, run }: Direction): boolean =>
  a * x + b * y + c === 0 && a * run + b * rise === 0;
