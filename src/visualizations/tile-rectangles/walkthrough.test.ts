import { describe, expect, it } from "vitest";
import { findRectangles, P, X_TILES, type Counts } from "../../core/tiles";
import { levelFrom } from "./examples";
import { LEVELS } from "./levels";
import { walkthrough } from "./walkthrough";

/** The number a TeX answer like "$2 + 3$" or "$2 \times 3 = 6$" works out to, if it's plain arithmetic. */
function value(label: string): number | null {
  if (!label.startsWith("$") || !label.endsWith("$")) return null;
  const expr = label
    .slice(1, -1)
    .split("=")
    .pop()!
    .replace(/\\times/g, "*")
    .trim();
  if (!/^[\d+* ]+$/.test(expr)) return null;
  return expr
    .split("+")
    .map((term) => term.split("*").reduce((acc, f) => acc * Number(f), 1))
    .reduce((a, b) => a + b, 0);
}

/** b and c from a TeX answer like "$x^2+5x+6$", if it is one. */
function trinomial(label: string): [number, number] | null {
  const m = /^\$x\^2\+(\d*)x\+(\d+)\$$/.exec(label);
  return m ? [m[1] === "" ? 1 : Number(m[1]), Number(m[2])] : null;
}

const pools: Counts[] = [
  ...LEVELS.map((l) => l.counts),
  { x2: 1, x: 4, "1": 4 },
  { x2: 1, x: 6, "1": 9 },
  { x2: 2, x: 6, "1": 4 },
  { x2: 1, x: 3, "1": 5 },
  { x2: 1, x: 2, "1": 3 },
  { x: 3, "1": 6 },
];

describe("challenge walkthrough", () => {
  it("has questions for every built-in level", () => {
    for (const l of LEVELS) expect(walkthrough(l).length).toBeGreaterThanOrEqual(2);
  });

  it("always has exactly one right answer, at least one wrong one, and no repeats", () => {
    for (const counts of pools)
      for (const step of walkthrough(levelFrom(counts))) {
        expect(step.options.filter((o) => o.correct)).toHaveLength(1);
        expect(step.options.length).toBeGreaterThanOrEqual(2);
        expect(new Set(step.options.map((o) => o.label)).size).toBe(step.options.length);
      }
  });

  it("never has a wrong answer that works out to the right number", () => {
    for (const counts of pools)
      for (const step of walkthrough(levelFrom(counts))) {
        const right = value(step.options.find((o) => o.correct)!.label);
        if (right === null) continue;
        for (const o of step.options.filter((o) => !o.correct)) expect(value(o.label)).not.toBe(right);
      }
  });

  it("offers fixes for impossible levels that really work, and decoys that really don't", () => {
    for (const counts of pools.filter((c) => findRectangles(c, X_TILES).length === 0)) {
      const last = walkthrough(levelFrom(counts)).at(-1)!;
      for (const o of last.options) {
        const bc = trinomial(o.label);
        if (!bc) continue;
        const works = findRectangles({ x2: 1, x: bc[0], "1": bc[1] }, X_TILES).length > 0;
        expect(works).toBe(o.correct);
      }
    }
  });

  it("asks to multiply out to the level's own collection", () => {
    const pool = { x2: 2, x: 5, "1": 2 };
    const multiply = walkthrough(levelFrom(pool)).at(-1)!;
    expect(multiply.options.find((o) => o.correct)!.label).toBe(`$${P.toTex(P.fromCounts(pool, X_TILES))}$`);
  });
});
