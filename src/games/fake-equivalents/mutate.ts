/** Makes believable wrong answers out of an expression: for practice bots, and when a prompt has too few mistakes. */
import {
  add,
  equivalent,
  fromPoly,
  mul,
  mustParse,
  negQ,
  q,
  render,
  scaleP,
  sub,
  toPoly,
  type Expr,
} from "../../core/math/expr";
import type { QPoly } from "../../core/math/expr";
import { pick } from "../../core/math";

/** Multiply only the first term: 3(x − 2) → 3x − 2. Works on the first product of a number and a sum. */
function forgetSecond(e: Expr): Expr | null {
  if (e.k === "mul" && (e.b.k === "add" || e.b.k === "sub"))
    return (e.b.k === "add" ? add : sub)(fromPoly(toPoly(mul(e.a, e.b.a)), letterOf(e)), e.b.b);
  if (e.k === "add" || e.k === "sub" || e.k === "mul" || e.k === "div") {
    const a = forgetSecond(e.a);
    if (a) return { ...e, a };
    const b = forgetSecond(e.b);
    return b && { ...e, b };
  }
  if (e.k === "neg") {
    const a = forgetSecond(e.a);
    return a && { ...e, a };
  }
  return null;
}

function letterOf(e: Expr): string {
  if (e.k === "var") return e.v;
  if (e.k === "num") return "";
  return letterOf(e.a) || ("b" in e ? letterOf(e.b) : "");
}

const change = (p: QPoly, i: number, to: QPoly[number]): QPoly => p.map((c, j) => (j === i ? to : c));

/** A wrong answer in the style of a classic mistake. Now and then it's accidentally true, like a student's. */
export function guessFake(rng: () => number, prompt: string, variable = "x"): string {
  const e = mustParse(prompt, variable);
  const p = toPoly(e);
  const filled = p.flatMap((c, i) => (c.n !== 0n ? [i] : []));
  const at = filled.length ? pick(rng, filled) : 0;
  const c = p[at] ?? q(0);
  const styles: (() => Expr | null)[] = [
    () => forgetSecond(e),
    () => fromPoly(change(p, at, negQ(c)), variable),
    () => fromPoly(change(p, at, { n: c.n + c.d, d: c.d }), variable),
    () => fromPoly(change(p, 0, { n: (p[0] ?? q(0)).n + 2n, d: (p[0] ?? q(0)).d }), variable),
    // A middle term goes missing.
    () => (p.length > 2 ? fromPoly(change(p, 1, q(0)), variable) : null),
    () => (filled.length > 1 ? fromPoly(scaleP(p, q(-1)), variable) : null),
    // True after all: written out properly.
    () => (rng() < 0.6 ? fromPoly(p, variable) : null),
  ];
  for (let i = 0; i < 10; i++) {
    const made = pick(rng, styles)();
    if (made) return render(made).text;
  }
  return render(fromPoly(p, variable)).text;
}

/** A guess that is certainly wrong, and different from everything in `avoid`. Null if it can't find one. */
export function wrongGuess(rng: () => number, prompt: string, variable: string, avoid: Expr[]): string | null {
  for (let i = 0; i < 30; i++) {
    const text = guessFake(rng, prompt, variable);
    const e = mustParse(text, variable);
    if (!avoid.some((o) => equivalent(o, e))) return text;
  }
  return null;
}
