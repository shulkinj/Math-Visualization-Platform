/** What a typed expression means, without the parentheses and spaces it was typed with. */
import { addP, equalP, evalP, ExprError, mulP, negQ, q, Q1, qText, scaleP, type Q, type QPoly } from "./q";

export type Expr =
  /** Zero or more, in its shortest form: "3", "0.5". Negatives are `neg`. */
  | { k: "num"; s: string }
  | { k: "var"; v: string }
  | { k: "neg"; a: Expr }
  | { k: "add" | "sub" | "mul" | "div"; a: Expr; b: Expr }
  | { k: "pow"; a: Expr; e: number };

export const num = (s: string | number): Expr => ({ k: "num", s: String(s) });
export const variable = (v = "x"): Expr => ({ k: "var", v });
export const pow = (a: Expr, e: number): Expr => ({ k: "pow", a, e });
/** A minus on the first factor belongs to the whole product, so (-2)(x) and -2x are the same thing. */
export const mul = (a: Expr, b: Expr): Expr => (a.k === "neg" ? neg(mul(a.a, b)) : { k: "mul", a, b });
export const div = (a: Expr, b: Expr): Expr => (a.k === "neg" ? neg(div(a.a, b)) : { k: "div", a, b });
export const neg = (a: Expr): Expr => ({ k: "neg", a });
export const add = (a: Expr, b: Expr): Expr => ({ k: "add", a, b });
export const sub = (a: Expr, b: Expr): Expr => ({ k: "sub", a, b });

export function numberValue(s: string): Q {
  const [whole, part = ""] = s.split(".");
  return q(BigInt(whole + part), 10n ** BigInt(part.length));
}

/** Multiply everything out and collect like terms. Two expressions are equal for every x when these match. */
export function toPoly(e: Expr): QPoly {
  switch (e.k) {
    case "num":
      return addP([numberValue(e.s)], []);
    case "var":
      return [q(0), Q1];
    case "neg":
      return scaleP(toPoly(e.a), negQ(Q1));
    case "add":
      return addP(toPoly(e.a), toPoly(e.b));
    case "sub":
      return addP(toPoly(e.a), scaleP(toPoly(e.b), negQ(Q1)));
    case "mul":
      return mulP(toPoly(e.a), toPoly(e.b));
    case "div": {
      const by = toPoly(e.b);
      if (by.length > 1) throw new ExprError("I can only divide by numbers.");
      if (by.length === 0) throw new ExprError("Nothing can be divided by zero.");
      return scaleP(toPoly(e.a), q(by[0].d, by[0].n));
    }
    case "pow": {
      const base = toPoly(e.a);
      let out: QPoly = [Q1];
      for (let i = 0; i < e.e; i++) out = mulP(out, base);
      return out;
    }
  }
}

/** Equal for every value of the variable, however they are written. */
export const equivalent = (a: Expr, b: Expr): boolean => equalP(toPoly(a), toPoly(b));

/** The exact value at a whole number or fraction. */
export const evaluate = (e: Expr, x: number | Q): Q => evalP(toPoly(e), typeof x === "number" ? q(x) : x);

/** The whole numbers in the range where both have the same value. */
export function agreementPoints(a: Expr, b: Expr, [from, to]: readonly [number, number] = [-5, 5]): number[] {
  const difference = addP(toPoly(a), scaleP(toPoly(b), negQ(Q1)));
  const out: number[] = [];
  for (let x = from; x <= to; x++) if (evalP(difference, q(x)).n === 0n) out.push(x);
  return out;
}

/** The usual way to write a polynomial, highest power first. */
export function fromPoly(p: QPoly, v = "x"): Expr {
  let out: Expr | null = null;
  for (let i = p.length - 1; i >= 0; i--) {
    const c = p[i];
    if (c.n === 0n) continue;
    const size: Q = c.n < 0n ? negQ(c) : c;
    const number: Expr = size.d === 1n ? num(qText(size)) : div(num(size.n.toString()), num(size.d.toString()));
    const letter = i === 0 ? null : i === 1 ? variable(v) : pow(variable(v), i);
    const term: Expr = !letter ? number : size.n === size.d ? letter : mul(number, letter);
    if (!out) out = c.n < 0n ? neg(term) : term;
    else out = c.n < 0n ? sub(out, term) : add(out, term);
  }
  return out ?? num(0);
}
