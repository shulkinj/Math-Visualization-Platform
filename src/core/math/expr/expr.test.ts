import { describe, expect, it } from "vitest";
import { mulberry32 } from "../random";
import {
  add,
  agreementPoints,
  div,
  equivalent,
  evaluate,
  fromPoly,
  mul,
  mustParse,
  neg,
  num,
  parseExpr,
  pow,
  qText,
  render,
  sub,
  toPoly,
  variable,
  type Expr,
} from "./index";

const same = (a: string, b: string) => equivalent(mustParse(a), mustParse(b));
const show = (s: string) => render(mustParse(s)).text;
const problem = (s: string, v?: string) => {
  const r = parseExpr(s, { variable: v });
  return r.ok ? null : r.error;
};

describe("reading expressions", () => {
  it("accepts every usual way of typing 3(x - 2)", () => {
    for (const s of ["3x - 6", "-6+3x", "3*(x-2)", "3×(x−2)", "3 (x - 2)", "3·(x-2)", "(x-2)3", "3X-6", "+3x-6"])
      expect(same(s, "3(x - 2)"), s).toBe(true);
  });
  it("multiplies, divides left to right and raises to powers", () => {
    expect(same("(x+1)(x-1)", "x^2 - 1")).toBe(true);
    expect(same("1/2x", "x/2")).toBe(true);
    expect(same("1/2x", "1/2*x")).toBe(true);
    expect(same("6/2(x+1)", "3x+3")).toBe(true);
    expect(same("0.5x", "x/2")).toBe(true);
    expect(same("0.1x+0.2x", "0.3x")).toBe(true);
    expect(same("x(x+2)", "x²+2x")).toBe(true);
    expect(same("-x^2", "(-x)^2")).toBe(false);
    expect(same("-x^2", "0-x*x")).toBe(true);
    expect(same("x³", "x*x*x")).toBe(true);
    expect(same("x^0", "1")).toBe(true);
    expect(same("x^(2)", "x^2")).toBe(true);
    expect(same("3*-2", "-6")).toBe(true);
    expect(same("x/(1+1)", "x/2")).toBe(true);
    expect(same("(x+3)^2", "x^2+9")).toBe(false);
    expect(same("x-x", "0")).toBe(true);
  });
  it("can use another letter", () => {
    expect(problem("3n - 6", "n")).toBeNull();
    expect(problem("3x - 6", "n")).toBe("The only letter here is n.");
  });
  it("says what went wrong, kindly", () => {
    expect(problem("3(")).toBe('I got stuck after the "(".');
    expect(problem("3x +")).toBe('I got stuck after the "+".');
    expect(problem("")).toBe("Type an expression.");
    expect(problem("*3")).toMatch(/can't start/);
    expect(problem("(x+1")).toMatch(/missing its/);
    expect(problem("x+1)")).toMatch(/no "\(" to match/);
    expect(problem("()")).toMatch(/stuck after/);
    expect(problem("3/x")).toBe("I can only divide by numbers.");
    expect(problem("3/(x-x)")).toBe("Nothing can be divided by zero.");
    expect(problem("y+1")).toBe("The only letter here is x.");
    expect(problem("x=3")).toMatch(/equals sign/);
    expect(problem("x3")).toBe("Write 3x to multiply, or x^3 for a power.");
    expect(problem("1.2.3")).toMatch(/as a number/);
    expect(problem("x^5")).toMatch(/0 to 4/);
    expect(problem("x^-1")).toMatch(/0 to 4/);
    expect(problem("x^2.5")).toMatch(/0 to 4/);
    expect(problem("x^2^2")).toMatch(/one power/);
    expect(problem("x^")).toBe('I got stuck after the "^".');
    expect(problem("x^3*x^2")).toMatch(/4 or less/);
    expect(problem("x😀")).toMatch(/don't know what "😀"/);
  });
  it("fails fast on hostile input", () => {
    const start = performance.now();
    expect(problem("x+".repeat(500_000))).toMatch(/too long/);
    expect(problem(" ".repeat(500_000))).toMatch(/too long/);
    expect(problem("x".repeat(41))).toMatch(/too long/);
    expect(problem("(((((((x)))))))")).toMatch(/too many parentheses/);
    expect(problem("((((((x))))))")).toBeNull();
    expect(problem("99999999999999999999")).toMatch(/too big/);
    expect(problem("0.00000000001x")).toMatch(/too big/);
    expect(problem("(((9999^4)^4)^4)^4")).toMatch(/too big/);
    expect(problem("-".repeat(39) + "x")).toBeNull();
    expect(problem("(".repeat(40))).not.toBeNull();
    for (const s of ["__proto__", "constructor", "x[0]", "<b>", "\\frac12", "NaN", "1e9"])
      expect(problem(s)).not.toBeNull();
    expect(performance.now() - start).toBeLessThan(500);
  });
});

describe("comparing expressions", () => {
  it("finds where two different expressions agree", () => {
    const at = (a: string, b: string) => agreementPoints(mustParse(a), mustParse(b));
    expect(at("(x+3)^2", "x^2+9")).toEqual([0]);
    expect(at("x^2 + x - 6", "3(x - 2)")).toEqual([0, 2]);
    expect(at("3x-2", "3x-6")).toEqual([]);
    expect(at("x", "x")).toHaveLength(11);
  });
  it("evaluates exactly", () => {
    expect(qText(evaluate(mustParse("x/3 - 1"), 1))).toBe("−2/3");
    expect(qText(evaluate(mustParse("3(x-2)"), -5))).toBe("−21");
  });
});

describe("writing expressions", () => {
  it("has one style, whatever was typed", () => {
    expect(render(mustParse("3*x-2"))).toEqual(render(mustParse("3x - 2")));
    expect(render(mustParse("3x-2"))).toEqual({ text: "3x − 2", tex: "3x - 2" });
    expect(show("((3))*((x-2))")).toBe("3(x − 2)");
    expect(show("(-2)(x-5)")).toBe("−2(x − 5)");
    expect(show("x*x*x")).toBe("x · x · x");
    expect(show("x^2x")).toBe("x² · x");
    expect(show("(2x)^3")).toBe("(2x)³");
    expect(show("(x+3)²")).toBe("(x + 3)²");
    expect(show("2*3")).toBe("2 · 3");
    expect(show("0.50x + 007")).toBe("0.5x + 7");
    expect(render(mustParse("1/2x"))).toEqual({ text: "(1/2)x", tex: "\\frac{1}{2}x" });
    expect(render(mustParse("(x+1)/2")).tex).toBe("\\frac{x + 1}{2}");
  });
  it("keeps the structure", () => {
    expect(show("3x - 2 + 0")).toBe("3x − 2 + 0");
    expect(show("4x-(x-3)")).toBe("4x − (x − 3)");
    expect(show("-6+3x")).toBe("−6 + 3x");
    expect(show("x+-2")).toBe("x + (−2)");
    expect(show("3(4x)")).toBe("3(4x)");
  });
});

/** A random expression of low degree, built from the same pieces a student has. */
function random(rng: () => number, depth: number, degree: number): Expr {
  const n = () => num(Math.floor(rng() * 10));
  if (depth === 0) return degree > 0 && rng() < 0.6 ? variable() : n();
  const sub1 = (d: number) => random(rng, depth - 1, d);
  switch (Math.floor(rng() * 7)) {
    case 0:
      return add(sub1(degree), sub1(degree));
    case 1:
      return sub(sub1(degree), sub1(degree));
    case 2:
      return neg(sub1(degree));
    case 3:
      return pow(sub1(degree >> 1), 2);
    case 4:
      return div(sub1(degree), num(1 + Math.floor(rng() * 9)));
    default:
      return mul(sub1(degree >> 1), sub1(degree - (degree >> 1)));
  }
}

describe("random expressions", () => {
  it("expands factored forms", () => {
    const rng = mulberry32(7);
    const n = () => Math.floor(rng() * 19) - 9;
    const s = (k: number) => (k < 0 ? `-${-k}` : `+${k}`);
    for (let i = 0; i < 300; i++) {
      const [a, b, c, d, k] = [n(), n(), n(), n(), n()];
      expect(
        same(`${k}(${a}x${s(b)})(${c}x${s(d)})`, `${k * a * c}x^2${s(k * (a * d + b * c))}x${s(k * b * d)}`),
        `${k} ${a} ${b} ${c} ${d}`,
      ).toBe(true);
    }
  });
  it("reads back what it wrote, with the same meaning and the same text", () => {
    const rng = mulberry32(11);
    for (let i = 0; i < 2000; i++) {
      const e = random(rng, 3, 4);
      const { text } = render(e);
      if (text.replace(/\s/g, "").length > 160) continue;
      const back = mustParse(text);
      expect(equivalent(back, e), text).toBe(true);
      expect(render(back)).toEqual(render(e));
      expect(equivalent(fromPoly(toPoly(e)), e)).toBe(true);
    }
  });
});
