/** Exact fractions on BigInt, so nothing a student types can lose precision. Kept small by a cap. */
export interface Q {
  readonly n: bigint;
  readonly d: bigint;
}

/** No numerator or denominator may pass this. It bounds the work any input can cause. */
const CAP = 1_000_000_000n;

export class ExprError extends Error {
  /** Where in the text it went wrong, or null for the whole thing. */
  readonly at: number | null;
  constructor(message: string, at: number | null = null) {
    super(message);
    this.at = at;
  }
}

const abs = (a: bigint) => (a < 0n ? -a : a);
const gcd = (a: bigint, b: bigint): bigint => {
  while (b) [a, b] = [b, a % b];
  return a;
};

function reduce(n: bigint, d: bigint): Q {
  if (d < 0n) [n, d] = [-n, -d];
  const g = gcd(abs(n), d) || 1n;
  return { n: n / g, d: d / g };
}

export const q = (n: bigint | number, d: bigint | number = 1): Q => reduce(BigInt(n), BigInt(d));
export const Q0 = q(0);
export const Q1 = q(1);
export const addQ = (a: Q, b: Q) => reduce(a.n * b.d + b.n * a.d, a.d * b.d);
export const mulQ = (a: Q, b: Q) => reduce(a.n * b.n, a.d * b.d);
export const negQ = (a: Q): Q => ({ n: -a.n, d: a.d });
export const eqQ = (a: Q, b: Q) => a.n === b.n && a.d === b.d;
export const toNumber = (a: Q) => Number(a.n) / Number(a.d);

/** Coefficients by power, constant first. Never ends in a zero, so zero itself is []. */
export type QPoly = readonly Q[];

export const MAX_DEGREE = 4;

function checked(cs: Q[]): QPoly {
  while (cs.length && cs[cs.length - 1].n === 0n) cs.pop();
  if (cs.length > MAX_DEGREE + 1) throw new ExprError(`Keep powers at ${MAX_DEGREE} or less.`);
  if (cs.some((c) => abs(c.n) > CAP || c.d > CAP)) throw new ExprError("That number is too big.");
  return cs;
}

export const addP = (a: QPoly, b: QPoly): QPoly =>
  checked(Array.from({ length: Math.max(a.length, b.length) }, (_, i) => addQ(a[i] ?? Q0, b[i] ?? Q0)));

export const scaleP = (a: QPoly, k: Q): QPoly => checked(a.map((c) => mulQ(c, k)));

export function mulP(a: QPoly, b: QPoly): QPoly {
  const out: Q[] = Array.from({ length: Math.max(0, a.length + b.length - 1) }, () => Q0);
  a.forEach((x, i) => b.forEach((y, j) => (out[i + j] = addQ(out[i + j], mulQ(x, y)))));
  return checked(out);
}

export const equalP = (a: QPoly, b: QPoly) => a.length === b.length && a.every((c, i) => eqQ(c, b[i]));

export const evalP = (p: QPoly, x: Q): Q => p.reduceRight((sum, c) => addQ(mulQ(sum, x), c), Q0);

/** "−3/2", with a real minus sign. */
export const qText = (a: Q) => `${a.n < 0n ? "−" : ""}${abs(a.n)}${a.d === 1n ? "" : `/${a.d}`}`;
