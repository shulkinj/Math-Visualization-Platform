import { describe, expect, it } from "vitest";
import { applyFactor, caption, factorOf, fmt, inverse, relation, transform, type Op } from "../../core/numberline";

const pair = (op: Op, k: number, a = -2, b = 3) => [transform(op, k, a), transform(op, k, b)];
const rel = (op: Op, k: number, a = -2, b = 3) => {
  const [x, y] = pair(op, k, a, b);
  return x === undefined || y === undefined ? undefined : relation(x, y);
};

describe("transform + relation", () => {
  it("multiply by -2 flips the order", () => {
    expect(pair("multiply", -2)).toEqual([4, -6]);
    expect(rel("multiply", -2)).toBe(">");
  });

  it("multiply by 2 keeps the order", () => {
    expect(pair("multiply", 2)).toEqual([-4, 6]);
    expect(rel("multiply", 2)).toBe("<");
  });

  it("multiply by 0 collapses both to 0", () => {
    expect(pair("multiply", 0)).toEqual([0, 0]);
    expect(Object.is(transform("multiply", 0, -2), -0)).toBe(false); // no "-0"
    expect(rel("multiply", 0)).toBe("=");
  });

  it("divide by -2 flips the order", () => {
    expect(pair("divide", -2)).toEqual([1, -1.5]);
    expect(rel("divide", -2)).toBe(">");
  });

  it("divide by 0 is undefined, not NaN or Infinity", () => {
    expect(transform("divide", 0, -2)).toBeUndefined();
    expect(transform("divide", 0, 3)).toBeUndefined();
    expect(transform("divide", 1e-12, 3)).toBeUndefined();
  });

  it("add never changes the order", () => {
    expect(pair("add", -3)).toEqual([-5, 0]);
    expect(rel("add", -3)).toBe("<");
  });

  it("equal numbers stay equal", () => {
    for (const op of ["multiply", "divide", "add"] as const) expect(rel(op, -2, 1.5, 1.5)).toBe("=");
    expect(relation(0.1 + 0.2, 0.3)).toBe("="); // epsilon, no flicker
  });
});

describe("helpers", () => {
  it("inverse undoes transform", () => {
    for (const op of ["multiply", "divide", "add"] as const) {
      expect(inverse(op, -2, transform(op, -2, 3)!)).toBeCloseTo(3);
    }
    expect(inverse("multiply", 0, 0)).toBeUndefined();
    expect(inverse("divide", 0, 2)).toBe(2); // frozen in place
  });

  it("factor animation matches transform", () => {
    expect(applyFactor("divide", factorOf("divide", -2)!, 3)).toBe(-1.5);
    expect(applyFactor("add", factorOf("add", 3)!, -2)).toBe(1);
    expect(factorOf("divide", 0)).toBeUndefined();
  });

  it("captions follow the sign of k", () => {
    expect(caption("multiply", 2)).toMatch(/^Positive/);
    expect(caption("multiply", -2)).toMatch(/^Negative/);
    expect(caption("multiply", 0)).toMatch(/become 0/);
    expect(caption("divide", -0.5)).toMatch(/^Negative/);
    expect(caption("divide", 0)).toBe("You can't divide by 0.");
    expect(caption("add", -3)).toMatch(/never changes/);
  });

  it("formats numbers", () => {
    expect(fmt(-1.5)).toBe("-1.5");
    expect(fmt(2 / 3)).toBe("0.67");
    expect(fmt(-0.001)).toBe("0");
    expect(fmt(4)).toBe("4");
  });
});
