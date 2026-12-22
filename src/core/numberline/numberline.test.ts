import { describe, expect, it } from "vitest";
import {
  answerFor,
  applyOp,
  applyToLinear,
  BOSS,
  claimById,
  CLAIMS,
  classify,
  CODE_ALPHABET,
  completionCode,
  contains,
  fmt,
  hashString,
  holdsAt,
  isBossMismatch,
  isCounterexample,
  isIsolated,
  leftSideAt,
  linearTex,
  makeMachines,
  makePredictItems,
  mulberry32,
  nextMove,
  RAY_PROBLEMS,
  relation,
  runMachine,
  shuffle,
  solveWith,
  toTex,
  transform,
  type Linear,
  type Op,
  type Probe,
  type Ray,
} from ".";

const ray = (dir: Ray["dir"], end: number, closed = false): Ray => ({ dir, end, closed });

describe("transform", () => {
  const cases: [Op, number, number, number, string][] = [
    ["multiply", -2, 4, -6, ">"],
    ["multiply", 2, -4, 6, "<"],
    ["multiply", 0, 0, 0, "="],
    ["divide", -2, 1, -1.5, ">"],
    ["add", -3, -5, 0, "<"],
  ];
  it.each(cases)("%s by %d on -2 and 3", (op, k, x, y, rel) => {
    expect(transform(op, k, -2)).toBe(x);
    expect(transform(op, k, 3)).toBe(y);
    expect(relation(x, y)).toBe(rel);
  });
  it("dividing by 0 is undefined", () => {
    expect(transform("divide", 0, -2)).toBeUndefined();
    expect(transform("divide", 0, 3)).toBeUndefined();
  });
});

describe("ray", () => {
  const go = (r: Ray, ...ops: [Op, number][]) =>
    ops.reduce<Ray | null>((acc, [op, k]) => (acc ? applyOp(acc, op, k) : null), r);

  it("follows the steps of a solution", () => {
    expect(go(ray("lt", 9), ["add", -1], ["divide", -2])).toEqual(ray("gt", -4));
    expect(go(ray("gt", 16), ["add", -4], ["divide", -3])).toEqual(ray("lt", -4));
    expect(go(ray("gt", 1, true), ["add", -4], ["multiply", -1])).toEqual(ray("lt", 3, true));
    expect(go(ray("lt", 3), ["multiply", -2])).toEqual(ray("gt", -6));
  });
  it("keeps direction for adding and for positive multipliers", () => {
    expect(applyOp(ray("lt", 3), "add", -5)).toEqual(ray("lt", -2));
    expect(applyOp(ray("gt", 3, true), "multiply", 2)).toEqual(ray("gt", 6, true));
  });
  it("is null when 0 is involved", () => {
    expect(applyOp(ray("lt", 3), "multiply", 0)).toBeNull();
    expect(applyOp(ray("lt", 3), "divide", 0)).toBeNull();
  });
  it("contains handles open and closed ends", () => {
    expect(contains(ray("lt", 3), 3)).toBe(false);
    expect(contains(ray("lt", 3, true), 3)).toBe(true);
    expect(contains(ray("gt", 3), 3)).toBe(false);
    expect(contains(ray("gt", 3, true), 3)).toBe(true);
    expect(contains(ray("lt", 3), 2.9)).toBe(true);
    expect(contains(ray("gt", 3), 2.9)).toBe(false);
  });
  it("agrees with transforming single numbers", () => {
    for (const op of ["add", "multiply", "divide"] as const)
      for (const k of [-3, -0.5, 0.5, 2])
        for (const r of [ray("lt", 1), ray("gt", -2, true)])
          for (let v = -6; v <= 6; v += 0.5)
            expect(contains(applyOp(r, op, k)!, transform(op, k, v)!)).toBe(contains(r, v));
  });
  it("writes TeX", () => {
    expect(toTex(ray("gt", -4), "x")).toBe("x > -4");
    expect(toTex(ray("lt", 3, true), "x")).toBe("x \\le 3");
    expect(toTex(ray("gt", 1, true), "4 - x")).toBe("4 - x \\ge 1");
  });
});

describe("ray problems", () => {
  const answers = ["x < 4", "x > -4", "x < -4", "x \\le 3", "x > -6"];
  it.each(RAY_PROBLEMS.map((p, i) => [p.label, p, answers[i]] as const))("%s reaches its answer", (_, p, tex) => {
    expect(solveWith(p)).toEqual(p.answer);
    expect(toTex(p.answer)).toBe(tex);
    const end = p.steps.reduce<Linear | undefined>((e, s) => e && applyToLinear(e, s), p.expr);
    expect(isIsolated(end!)).toBe(true);
    // The answer and the original agree on every number, not just the end.
    for (let x = -10; x <= 10; x += 0.5) expect(contains(p.answer, x)).toBe(holdsAt(p, x));
  });
  it("hints lead to the answer", () => {
    for (const p of RAY_PROBLEMS) {
      let e = p.expr;
      let r: Ray | null = p.ray;
      for (let i = 0; i < 4 && !isIsolated(e); i++) {
        const m = nextMove(e)!;
        e = applyToLinear(e, m)!;
        r = applyOp(r!, m.op, m.k);
      }
      expect(r).toEqual(p.answer);
      expect(nextMove(e)).toBeNull();
    }
  });
  it("writes the left side", () => {
    expect(linearTex({ m: -2, c: 1 })).toBe("-2x + 1");
    expect(linearTex({ m: 1, c: 0 })).toBe("x");
    expect(linearTex({ m: -1, c: -3 })).toBe("-x - 3");
    expect(linearTex({ m: -0.5, c: 0 })).toBe("-\\frac{x}{2}");
    expect(linearTex({ m: 2 / 3, c: 1 / 3 })).toBe("\\frac{2x}{3} + \\frac{1}{3}");
  });
});

describe("prng", () => {
  it("is deterministic and in range", () => {
    const [f, g] = [mulberry32(5), mulberry32(5)];
    for (let i = 0; i < 100; i++) {
      const v = f();
      expect(v).toBe(g());
      expect(v >= 0 && v < 1).toBe(true);
    }
    expect(hashString("a")).toBe(hashString("a"));
    expect(hashString("a")).not.toBe(hashString("b"));
    expect(shuffle(mulberry32(1), [1, 2, 3, 4]).sort()).toEqual([1, 2, 3, 4]);
  });
});

describe("predict items", () => {
  it("are the same for the same seed", () => {
    expect(makePredictItems(7, "mixed", 20)).toEqual(makePredictItems(7, "mixed", 20));
    expect(makePredictItems(7, "mixed", 20)).not.toEqual(makePredictItems(8, "mixed", 20));
  });
  it("follow the rules of each kind", () => {
    for (let seed = 0; seed <= 200; seed++) {
      for (const kind of ["positive", "mixed"] as const) {
        const items = makePredictItems(seed, kind, 10);
        for (const it of items) {
          expect(it.a).not.toBe(it.b);
          expect(it.op).not.toBe("add");
          expect(it.answer).toBe(answerFor(it));
          expect(it.answer).toBe(it.k < 0 ? "flip" : "same");
          // Images stay on the line, which runs from -13 to 13.
          for (const v of [it.a, it.b]) expect(Math.abs(transform(it.op, it.k, v)!)).toBeLessThanOrEqual(12);
        }
        const seen = new Set(items.map((i) => i.answer));
        expect([...seen].sort()).toEqual(kind === "positive" ? ["same"] : ["flip", "same"]);
      }
      expect(new Set(makePredictItems(seed, "mixed", 2).map((i) => i.answer)).size).toBe(2);
    }
  });
  it("answerFor covers the special cases", () => {
    expect(answerFor({ a: 1, b: 2, op: "multiply", k: 0 })).toBe("equal");
    expect(answerFor({ a: 1, b: 2, op: "add", k: -3 })).toBe("same");
    expect(answerFor({ a: 1, b: 2, op: "divide", k: 0 })).toBeNull();
  });
});

describe("machines", () => {
  it("has one of each kind, and any two probes tell them apart", () => {
    const inputs = [-3, -1.5, 0, 0.5, 3];
    for (let seed = 0; seed <= 200; seed++) {
      const ms = makeMachines(seed);
      expect(ms.map((m) => m.kind).sort()).toEqual(["slide", "spin", "stretch"]);
      for (const m of ms)
        for (const x1 of inputs)
          for (const x2 of inputs) {
            if (x1 === x2) continue;
            const probe = (x: number): Probe => [x, runMachine(m, x)];
            expect(classify([probe(x1), probe(x2)])).toBe(m.kind);
            expect(Math.abs(runMachine(m, x1))).toBeLessThanOrEqual(12);
          }
    }
  });
  it("needs two different inputs", () => {
    expect(() =>
      classify([
        [1, 2],
        [1, 2],
      ]),
    ).toThrow();
  });
  it("comes in different orders", () => {
    const orders = new Set(
      Array.from({ length: 50 }, (_, s) =>
        makeMachines(s)
          .map((m) => m.kind)
          .join(),
      ),
    );
    expect(orders.size).toBe(6);
  });
});

describe("claims", () => {
  const [bigger, addNeg, zero, divide] = CLAIMS;
  it("each has a counterexample", () => {
    expect(isCounterexample(bigger, { op: "multiply", k: 0.5, a: 3, b: 4 })).toBe(true);
    expect(isCounterexample(zero, { op: "multiply", k: 0, a: 1, b: 2 })).toBe(true);
    expect(isCounterexample(addNeg, { op: "add", k: -2, a: -2, b: 3 })).toBe(true);
    expect(isCounterexample(divide, { op: "divide", k: -2, a: -2, b: 3 })).toBe(true);
  });
  it("settings that fit the claim, or aren't about it, don't count", () => {
    expect(isCounterexample(bigger, { op: "multiply", k: 2, a: 1, b: 2 })).toBe(false);
    expect(isCounterexample(bigger, { op: "divide", k: 2, a: 1, b: 2 })).toBe(false);
    expect(isCounterexample(divide, { op: "divide", k: 2, a: 1, b: 2 })).toBe(false);
    expect(isCounterexample(divide, { op: "divide", k: 0, a: 1, b: 2 })).toBe(false);
    expect(isCounterexample(zero, { op: "multiply", k: 0, a: 2, b: 2 })).toBe(false);
    expect(isCounterexample(addNeg, { op: "add", k: 2, a: -2, b: 3 })).toBe(false);
  });
  it("is worded exactly as agreed", () => {
    expect(claimById("divide-never").text).toBe("Dividing by a number never reverses the order.");
  });
});

describe("the boss", () => {
  it("catches the wrong answer", () => {
    expect(holdsAt(BOSS.problem, 0)).toBe(true);
    expect(holdsAt(BOSS.problem, -5)).toBe(false);
    expect(leftSideAt(BOSS.problem, -5)).toBe(11);
    expect(contains(BOSS.wrong, -5)).toBe(true);
    expect(isBossMismatch(-5)).toBe(true);
    expect(isBossMismatch(-4)).toBe(false);
  });
});

describe("completion code", () => {
  it("is 4 readable characters, the same every time", () => {
    for (let seed = 0; seed <= 500; seed++) {
      const code = completionCode(seed);
      expect(code).toBe(completionCode(seed));
      expect(code).toHaveLength(4);
      for (const ch of code) expect(CODE_ALPHABET).toContain(ch);
    }
    expect(CODE_ALPHABET).not.toMatch(/[ILO01]/);
    expect(completionCode(7)).not.toBe(completionCode(8));
  });
});

it("fmt never shows -0", () => expect(fmt(-0.0001)).toBe("0"));
