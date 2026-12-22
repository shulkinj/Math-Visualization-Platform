// Pure math for number-line modules: where a number lands, and how two numbers compare. No React.

export type Op = "multiply" | "divide" | "add";
export type Relation = "<" | ">" | "=";

/** Differences smaller than this count as equal, so the symbol doesn't flicker. */
export const EPS = 1e-9;

const isZero = (n: number) => Math.abs(n) < EPS;
const clean = (n: number) => n + 0; // turns -0 into 0

/** Where x lands after the operation. Undefined when it can't be done (dividing by 0). */
export function transform(op: Op, k: number, x: number): number | undefined {
  switch (op) {
    case "multiply":
      return clean(k * x);
    case "divide":
      return isZero(k) ? undefined : clean(x / k);
    case "add":
      return clean(x + k);
  }
}

/** The number that lands at y, i.e. the inverse of transform. Undefined when it can't be undone. */
export function inverse(op: Op, k: number, y: number): number | undefined {
  switch (op) {
    case "multiply":
      return isZero(k) ? undefined : clean(y / k);
    case "divide":
      return isZero(k) ? y : clean(y * k); // dividing by 0 freezes the points where they are
    case "add":
      return clean(y - k);
  }
}

/**
 * The amount that actually moves the line: the multiplier for multiply,
 * 1/k for divide, the shift for add. Animating this one (instead of k)
 * makes divide glide smoothly through 0 rather than flying off to infinity.
 */
export function factorOf(op: Op, k: number): number | undefined {
  if (op === "divide") return isZero(k) ? undefined : 1 / k;
  return k;
}

/** Position of x for a given factor (see factorOf). */
export function applyFactor(op: Op, factor: number, x: number): number {
  return clean(op === "add" ? x + factor : factor * x);
}

export function relation(x: number, y: number): Relation {
  const d = x - y;
  if (isZero(d)) return "=";
  return d < 0 ? "<" : ">";
}

const POSITIVE = "Positive: the line stretches but the order stays the same.";
const NEGATIVE = "Negative: the line flips over 0, so left and right swap. The symbol must flip too.";

export function caption(op: Op, k: number): string {
  if (op === "add") return "Sliding the whole line never changes the order, whatever k is.";
  if (isZero(k)) {
    return op === "divide"
      ? "You can't divide by 0."
      : "Both numbers become 0. We lose the difference, so you can't undo multiplying by 0.";
  }
  const base = k > 0 ? POSITIVE : NEGATIVE;
  return op === "divide" ? `${base} (Dividing by k is the same as multiplying by 1/k.)` : base;
}

/** At most 2 decimals, no trailing zeros, never "-0". */
export function fmt(n: number): string {
  const r = Math.round(n * 100) / 100;
  return String(Math.abs(r) < 0.005 ? 0 : r);
}
