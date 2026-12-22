/** Writes a grouping as symbols (TeX) and as words, always in the order the student grouped it. */
import * as F from "./frac";
import type { KindRule } from "./grouping";
import { add, isConstant, isOne, joinTerms, mul, terms, toTex, type Poly, type Term } from "./poly";

const isSum = (p: Poly) => terms(p).length > 1;
const paren = (p: Poly) => (isSum(p) ? `(${toTex(p)})` : toTex(p));

/** The two sides of count times size, constant first. Null when it isn't written as a product. */
function factorsOf({ count, size }: KindRule): [Poly, Poly] | null {
  if (isOne(count) || isOne(size) || (isConstant(count) && isConstant(size))) return null;
  return isConstant(size) ? [size, count] : [count, size];
}

/** One kind's part of the rule. `inSum` says there are other kinds too, so a bare sum needs parentheses. */
export function kindTex(kind: KindRule, inSum: boolean): string {
  const factors = factorsOf(kind);
  if (!factors) {
    const p = mul(kind.count, kind.size);
    return inSum ? paren(p) : toTex(p);
  }
  const [a, b] = factors.map(paren);
  // "3n", "3(n-1)" and "(n+1)n" are clear side by side. "n n" and "3 2n" aren't, so those get a dot.
  const clear = b.startsWith("(") || (b.startsWith("n") && (a.endsWith(")") || isConstant(factors[0])));
  return clear ? a + b : `${a} \\cdot ${b}`;
}

/** Each kind's part, in order. Join with " + " (or color them first). */
export const exprParts = (kinds: readonly KindRule[]): string[] => kinds.map((k) => kindTex(k, kinds.length > 1));

/** "4 + 3(n-1)" */
export const exprTex = (kinds: readonly KindRule[]): string => exprParts(kinds).join(" + ");

function termWords({ coef, power }: Term): string {
  const c = coef.d === 1 ? String(coef.n) : `(${coef.n}/${coef.d})`;
  if (power === 0) return c;
  const n = "n" + (["", "", "²", "³"][power] ?? `^${power}`);
  if (c === "1") return n;
  return c === "-1" ? `-${n}` : c + n;
}

/** "n", "2n", or "(n − 1)" */
function amount(p: Poly): string {
  const ts = terms(p).map(termWords);
  if (ts.length === 0) return "0";
  const text = ts.reduce((out, t) => (t.startsWith("-") ? `${out} − ${t.slice(1)}` : `${out} + ${t}`));
  return (ts.length > 1 ? `(${text})` : text).replaceAll("-", "−");
}

export function kindWords({ count, size }: KindRule): string {
  if (isOne(size)) return `${amount(count)} ${isOne(count) ? "dot" : "dots"}`;
  if (isOne(count)) return `${amount(size)} dots`;
  return `${amount(count)} groups of ${amount(size)} dots`;
}

/** Each kind in words, in order. */
export const wordParts = (kinds: readonly KindRule[]): string[] => kinds.map(kindWords);

/** "4 dots + 3 groups of (n − 1) dots" */
export const words = (kinds: readonly KindRule[]): string => wordParts(kinds).join(" + ");

/** True when a kind is written as something times a sum in parentheses, like 3(n-1). */
export const hasProductWithSum = (kinds: readonly KindRule[]) => kinds.some((k) => factorsOf(k)?.some(isSum) ?? false);

/** Every term of every kind, multiplied out but not combined. */
function flattened(kinds: readonly KindRule[]): Term[] {
  return kinds.flatMap((k) => {
    const factors = factorsOf(k);
    if (!factors) return terms(mul(k.count, k.size));
    const [a, b] = factors.map(terms);
    return a.flatMap((x) => b.map((y) => ({ coef: F.mul(x.coef, y.coef), power: x.power + y.power })));
  });
}

function stepsFor(kinds: readonly KindRule[]): string[] {
  const steps = [exprTex(kinds)];
  if (hasProductWithSum(kinds)) steps.push(joinTerms(flattened(kinds), true));
  const total = kinds.reduce<Poly>((sum, k) => add(sum, mul(k.count, k.size)), []);
  steps.push(joinTerms(terms(total), true));
  // Skip a line that repeats the next one, keeping the later (final) form.
  const bare = steps.map((s) => s.replaceAll(" ", ""));
  return steps.filter((_, i) => bare[i] !== bare[i + 1]);
}

/** For each side, TeX lines from the student's own rule down to the shared combined form. */
export const explainEquivalence = (
  kindsA: readonly KindRule[],
  kindsB: readonly KindRule[],
): { a: string[]; b: string[] } => ({ a: stepsFor(kindsA), b: stepsFor(kindsB) });
