import { describe, expect, it } from "vitest";
import { LEVELS } from "./levels";
import { equationTex, evalSide, parseEquation, parseTerm, status, type Equation } from "./model";
import { addToBoth, canonKey, combineAll, distribute, itemOptions, moveAcross, scaleBoth, shortestPath } from "./moves";
import { rat } from "./rational";

const parse = (s: string): Equation => {
  const r = parseEquation(s);
  if (!r.ok) throw new Error(r.error);
  return r.eq;
};
const tex = (s: string) => equationTex(parse(s));

describe("parser", () => {
  it("reads common forms", () => {
    expect(tex("3x + 5 = 2x - 7")).toBe("3x + 5 = 2x - 7");
    expect(tex("x/3 + 2 = 6")).toBe("\\frac{x}{3} + 2 = 6");
    expect(tex("1/2x = 4")).toBe("\\frac{x}{2} = 4");
    expect(tex("0.5x − 1 = 2")).toBe("\\frac{x}{2} - 1 = 2");
    expect(tex("-(x - 2) = 3")).toBe("-\\left(x - 2\\right) = 3");
    expect(tex("2*x = 0")).toBe("2x = 0");
  });

  it("explains what's wrong", () => {
    const err = (s: string) => {
      const r = parseEquation(s);
      return r.ok ? null : r.error;
    };
    expect(err("x^2 = 4")).toMatch(/linear/);
    expect(err("2y = 4")).toMatch(/Use x/);
    expect(err("x + 1")).toMatch(/=/);
    expect(err("2(3(x)) = 1")).toMatch(/one level/);
    expect(err("2 = 3")).toMatch(/no x/);
    expect(err("x/0 = 1")).toMatch(/divide by 0/);
    expect(err("2x 3 = 1")).toMatch(/between terms/);
  });

  it("parses single terms for free moves", () => {
    const t = parseTerm("-2x");
    expect(t.ok && t.term.kind === "x" && t.term.coef.n === -2).toBe(true);
    expect(parseTerm("2 + x").ok).toBe(false);
  });
});

describe("moves", () => {
  it("moving a term across flips its sign and keeps its id", () => {
    const eq = parse("x + 5 = 12");
    const five = eq.left[1];
    const r = moveAcross(eq, "left", five.id).result;
    expect(equationTex(r)).toBe("x = 12 - 5");
    expect(r.right[1].id).toBe(five.id);
  });

  it("adding to both sides cancels the zero pair", () => {
    const eq = parse("x + 5 = 12");
    const m = addToBoth(eq, "c", rat(-5));
    expect(equationTex(m.result)).toBe("x = 12 - 5");
    expect(m.frames).toHaveLength(3); // appear, cancel, settle
  });

  it("the shortcut and the both-sides move give the same equation", () => {
    const eq = parse("5x - 4 = 2x + 8");
    const id = eq.right[0].id;
    const [across, both] = itemOptions(eq, "right", id);
    expect(canonKey(across.run().result)).toBe(canonKey(both.run().result));
  });

  it("combines like terms, removing pairs that sum to zero", () => {
    expect(equationTex(combineAll(parse("3 + 2x - 3 = 4 + x + 1"))!.result)).toBe("2x = 5 + x"); // order of first appearance is kept
    expect(combineAll(parse("2x = 4"))).toBeNull();
  });

  it("distributes and divides through groups", () => {
    const eq = parse("2(x + 3) = 14");
    expect(equationTex(distribute(eq, "left", eq.left[0].id).result)).toBe("2x + 6 = 14");
    expect(equationTex(scaleBoth(eq, "div", rat(2)).result)).toBe("x + 3 = 7"); // parentheses drop away
  });
});

describe("status", () => {
  it("recognises solved, impossible and always-true equations", () => {
    expect(status(parse("x = 7"))).toMatchObject({ kind: "solved", value: rat(7) });
    expect(status(parse("-3 = x"))).toMatchObject({ kind: "solved", value: rat(-3) });
    expect(status(parse("x + 1 = 7")).kind).toBe("solving");
    expect(status({ left: [], right: parse("x = 5").right })).toMatchObject({ kind: "none" });
    expect(status({ left: parse("x = 2").right, right: parse("x = 2").right })).toMatchObject({ kind: "all" });
  });

  it("evaluates sides exactly", () => {
    const eq = parse("(x + 4)/2 = x - 1");
    expect(evalSide(eq.left, rat(6))).toEqual(rat(5));
    expect(evalSide(eq.right, rat(6))).toEqual(rat(5));
  });
});

describe("shortest path", () => {
  it("finds the fewest moves for every built-in level", () => {
    const pars = LEVELS.map((l) => shortestPath(parse(l.eq)));
    expect(pars).toEqual([2, 1, 3, 3, 4, 3, 4, 5, 3, 3]);
  });

  it("every built-in level parses and is unsolved at the start", () => {
    for (const l of LEVELS) expect(status(parse(l.eq)).kind).toBe("solving");
  });
});
