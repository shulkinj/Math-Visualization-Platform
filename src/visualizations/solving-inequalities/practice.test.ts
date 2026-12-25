import { describe, expect, it } from "vitest";
import { equationTex, parseInequality, shortestPath, status } from "../../core/algebra";
import type { SolvingProblem } from "../../core/solving";
import { slipsAt, trapsFor } from "../../core/solving";
import { LEVELS } from "./levels";
import practice from "./practice";
import examples from "./practice.examples";

const read = (text: string) => {
  const r = parseInequality(text);
  if (!r.ok) throw new Error(r.error);
  return r.eq;
};

describe("built-in puzzles", () => {
  it("can all be finished", () => {
    for (const { eq } of LEVELS) {
      expect(status(read(eq)).kind).toBe("solving");
      expect(shortestPath(read(eq)), eq).toBeLessThanOrEqual(6);
    }
  });
});

it("wants the graph as well as the solution", () => {
  const p: SolvingProblem = { mode: "avoid", equation: "-2x < 10", skill: "ineq.flip-when-negative", graph: true };
  const moves = [{ do: "item", side: "left", at: 0, key: "iso" } as const];
  const graph = { end: -5, closed: false, dir: "right" } as const;
  expect(practice.check(p, { moves })).toMatchObject({ correct: false, detail: "Not finished" });
  expect(practice.check(p, { moves, graph })).toMatchObject({
    correct: true,
    detail: "x > −5, in 1 move",
    skills: ["ineq.flip-when-negative", "ineq.one-step", "ineq.graph"],
  });
  expect(practice.check(p, { moves, graph: { ...graph, closed: true } })).toMatchObject({
    correct: false,
    mistake: "mixed-up-open-and-closed",
    skills: ["ineq.graph"],
  });
});

it("always offers forgetting to turn the sign around, where it could happen", () => {
  const eq = read("-3x < 12");
  const p: SolvingProblem = { mode: "avoid", equation: "-3x < 12", skill: "ineq.flip-when-negative" };
  const traps = trapsFor(p, eq, eq.left[0].id, []);
  const kept = traps.find((t) => t.mistake === "kept-sign-direction")!;
  expect(equationTex(kept.result)).toBe("x < -4");
  expect(kept.label).toBe("Divide both sides by $\\left(-3\\right)$");
});

it("never offers a wrong step that has the same solutions", () => {
  for (const text of ["-3x < 12", "4 - 2x >= 3(x - 2)", "-x/4 + 2 > 5", "3(x + 1) < 3x + 5", "x < x + 1"])
    for (const s of slipsAt(read(text))) {
      const at = (t: ReturnType<typeof read>) =>
        Array.from({ length: 401 }, (_, i) => (i - 200) / 2).map((x) => {
          const side = (items: typeof t.left): number =>
            items.reduce((sum, i) => {
              if (i.type === "group") return sum + (i.factor.n / i.factor.d) * side(i.terms);
              return sum + (i.coef.n / i.coef.d) * (i.kind === "x" ? x : 1);
            }, 0);
          const gap = side(t.left) - side(t.right);
          return Math.abs(gap) < 1e-9 ? t.rel!.endsWith("=") : t.rel!.startsWith("<") ? gap < 0 : gap > 0;
        });
      expect(at(s.result), `${text}: ${s.key}`).not.toEqual(at(read(text)));
    }
});

it("mixes the three kinds of ending", () => {
  for (let seed = 0; seed < 50; seed++) {
    const ends = practice
      .generate({ seed, level: 7, count: 6, mode: "avoid" })
      .map((p) => practice.check(p, examples.solve(p)).detail!.split(",")[0]);
    for (const end of ["No solution", "Every number works"]) expect(ends.filter((e) => e === end)).toHaveLength(2);
  }
});
