import { describe, expect, it } from "vitest";
import {
  addToBoth,
  canonKey,
  combineAll,
  combinePair,
  distribute,
  factorOut,
  equationTex,
  evalSide,
  itemOptions,
  moveAcross,
  parseEquation,
  parseTerm,
  rat,
  scaleBoth,
  shortestPath,
  status,
  type Equation,
} from ".";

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

describe("combining frames", () => {
  it("marks the like terms that join, separately from terms that cancel", () => {
    const eq = parse("3x + 2 + 2x - 2 = 1");
    const [x1, c1, x2, c2] = eq.left.map((i) => i.id);
    const r = combineAll(eq)!;
    expect(r.frames[0].merge).toEqual([x1, x2]);
    expect(r.frames[1]).toMatchObject({ cancel: [c1, c2], merge: [x1, x2] });
    expect(r.frames.at(-1)!.merge).toBeUndefined();
  });

  it("marks a combined pair, but not a pair that cancels", () => {
    const eq = parse("3x + 2x - 3x = 1");
    const [a, b, c] = eq.left.map((i) => i.id);
    const pair = combinePair(eq, "left", a, b);
    expect(pair.frames.map((f) => f.merge)).toEqual([[a, b], undefined]);
    expect(combinePair(eq, "left", a, c).frames.some((f) => f.merge)).toBe(false);
  });
});

describe("slow frames", () => {
  it("marks every frame of distributing and factoring out, and no others", () => {
    const eq = parse("2(x + 3) + 4x + 6 = 3x + 1");
    const [g, , six] = eq.left;
    const dist = distribute(eq, "left", g.id).frames;
    const fact = factorOut(eq, "left", rat(2)).frames;
    // pending (slow) -> parentheses hidden -> final (slow)
    expect(dist.map((f) => [!!f.slow, f.hideGroup ?? null])).toEqual([
      [true, null],
      [false, g.id],
      [true, null],
    ]);
    expect(fact.map((f) => [!!f.slow, !!f.hideGroup])).toEqual([
      [true, false],
      [false, true],
      [true, false],
    ]);
    // Factoring out hides the new group, which is the one in the final equation.
    expect(fact[1].hideGroup).toBe(fact[2].eq.left.find((i) => i.type === "group" && i.id !== g.id)!.id);
    expect(moveAcross(eq, "left", six.id).frames.some((f) => f.slow)).toBe(false);
    expect(scaleBoth(eq, "mul", rat(2)).frames.some((f) => f.slow)).toBe(false);
  });
});

describe("factoring out", () => {
  const options = (eq: Equation, side: "left" | "right" = "left") =>
    itemOptions(eq, side, eq[side][0].id).filter((o) => o.key.startsWith("factor"));

  it("pulls the greatest common factor out of a side", () => {
    const eq = parse("4x + 6 = 10");
    expect(options(eq).map((o) => o.key)).toEqual(["factor-2/1"]);
    const r = factorOut(eq, "left", rat(2));
    expect(equationTex(r.result)).toBe("2\\left(2x + 3\\right) = 10");
    expect(r.frames[0].pending?.k).toEqual(rat(2));
  });

  it("is the reverse of distributing, and keeps ids so terms can glide", () => {
    const eq = parse("6x - 9 = 3");
    const factored = factorOut(eq, "left", rat(3)).result;
    const g = factored.left[0];
    expect(g.type).toBe("group");
    if (g.type === "group") expect(g.terms.map((t) => t.id)).toEqual(eq.left.map((i) => i.id));
    expect(equationTex(distribute(factored, "left", g.id).result)).toBe("6x - 9 = 3");
  });

  it("offers a negative factor when the terms start with a minus", () => {
    const eq = parse("-2x - 6 = 4");
    expect(options(eq).map((o) => o.key)).toEqual(["factor-2/1", "factor--2/1"]);
    expect(equationTex(factorOut(eq, "left", rat(-2)).result)).toBe("-2\\left(x + 3\\right) = 4");
    expect(options(parse("-x - 3 = 4")).map((o) => o.key)).toEqual(["factor--1/1"]);
  });

  it("handles fractions and leaves existing groups alone", () => {
    expect(equationTex(factorOut(parse("x/2 + 3/2 = 4"), "left", rat(1, 2)).result)).toBe(
      "\\frac{1}{2}\\left(x + 3\\right) = 4",
    );
    const eq = parse("2(x + 1) + 4x + 6 = 0");
    expect(equationTex(factorOut(eq, "left", rat(2)).result)).toBe(
      "2\\left(x + 1\\right) + 2\\left(2x + 3\\right) = 0",
    );
  });

  it("isn't offered when there's nothing to factor", () => {
    expect(options(parse("3x + 5 = 1"))).toEqual([]);
    expect(options(parse("4x = 8"))).toEqual([]);
  });
});

describe("shortest path", () => {
  it("finds the fewest moves", () => {
    expect(shortestPath(parse("x + 3 = 5"))).toBe(2); // move the 3 across, then combine 5 - 3
    expect(shortestPath(parse("x = 4"))).toBe(0);
    expect(shortestPath(parse("3(x + 1) = 3x + 5"))).toBe(2); // subtracting 3x clears both sides at once
  });
});
