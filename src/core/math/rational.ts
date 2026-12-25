/** Exact fractions, so 1/3 stays 1/3 instead of 0.3333… */
export interface Rat {
  readonly n: number;
  readonly d: number;
}

const gcd = (a: number, b: number): number => {
  a = Math.abs(a);
  b = Math.abs(b);
  while (b) [a, b] = [b, a % b];
  return a;
};

export function rat(n: number, d = 1): Rat {
  if (d === 0) throw new RangeError("Division by zero");
  if (!Number.isInteger(n) || !Number.isInteger(d)) throw new RangeError("Fractions need whole numbers");
  if (d < 0) {
    n = -n;
    d = -d;
  }
  const g = gcd(n, d) || 1;
  return { n: n / g + 0, d: d / g }; // "+ 0" turns -0 into 0
}

export const ZERO = rat(0);
export const ONE = rat(1);

export const add = (a: Rat, b: Rat) => rat(a.n * b.d + b.n * a.d, a.d * b.d);
export const sub = (a: Rat, b: Rat) => rat(a.n * b.d - b.n * a.d, a.d * b.d);
export const mul = (a: Rat, b: Rat) => rat(a.n * b.n, a.d * b.d);
export const div = (a: Rat, b: Rat) => rat(a.n * b.d, a.d * b.n);
export const neg = (a: Rat) => rat(-a.n, a.d);
export const abs = (a: Rat) => rat(Math.abs(a.n), a.d);
export const isZero = (a: Rat) => a.n === 0;
export const isOne = (a: Rat) => a.n === 1 && a.d === 1;
export const eqR = (a: Rat, b: Rat) => a.n === b.n && a.d === b.d;
export const sign = (a: Rat) => Math.sign(a.n);
export const lcmInt = (a: number, b: number) => (a / gcd(a, b)) * b;
export const gcdInt = gcd;

/** The biggest positive number that divides all of them evenly: 4 and 6 give 2, 1/2 and 3/2 give 1/2. */
export const commonFactor = (rs: Rat[]): Rat =>
  rat(
    rs.reduce((g, r) => gcd(g, r.n), 0) || 1,
    rs.reduce((l, r) => lcmInt(l, r.d), 1),
  );

/** "2.5" → 5/2 */
export function fromDecimal(s: string): Rat {
  const [i = "", f = ""] = s.split(".");
  return rat(Number((i || "0") + f), 10 ** f.length);
}

export function ratTex(r: Rat): string {
  if (r.d === 1) return String(r.n);
  return `${r.n < 0 ? "-" : ""}\\frac{${Math.abs(r.n)}}{${r.d}}`;
}

/** Like ratTex, but wraps negatives in parentheses for use after ⋅ or ÷. */
export const ratTexParen = (r: Rat) => (r.n < 0 ? `\\left(${ratTex(r)}\\right)` : ratTex(r));
