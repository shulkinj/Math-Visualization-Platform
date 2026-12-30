import { describe, expect, it } from "vitest";
import { hasDuplicates } from "../../core/patterns";
import { circles, isWhole, proofProblem } from "../../core/proofs";
import { faults, lineSays, truthOf } from "./argue";
import { CLAIMS } from "./claims";
import { DOT_PROOFS } from "./dotProofs";
import practice, { readProblem, writeProblem, type ProofProblem } from "./practice";
import { ORDERS, verdictOf, WORKS } from "./practice.examples";

describe("claims", () => {
  it("each has its own id, and enough of every kind", () => {
    expect(new Set(CLAIMS.map((c) => c.id)).size).toBe(CLAIMS.length);
    expect(CLAIMS.map((c) => c.id).sort()).toEqual(Object.keys(WORKS).sort());
    for (const v of ["always", "sometimes", "never"])
      expect(CLAIMS.filter((c) => truthOf(c) === v).length).toBeGreaterThanOrEqual(6);
  });
  it.each(CLAIMS)("$id is judged the same from its few numbers as from hundreds", (claim) => {
    const [about, works] = WORKS[claim.id];
    expect(truthOf(claim)).toBe(verdictOf(claim.id));
    for (const n of about) expect(claim.holds(n), String(n)).toBe(works(n));
    for (const n of claim.pool) expect(claim.holds(n), String(n)).toBe(works(n));
    // Long decimals would look like a mistake.
    for (const n of claim.pool) expect(claim.tells(n, claim.holds(n))).not.toMatch(/\.\d{4}|-|NaN/);
  });
});

describe("dot proofs", () => {
  const permutations = (list: string[]): string[][] =>
    list.length < 2 ? [list] : list.flatMap((x) => permutations(list.filter((y) => y !== x)).map((p) => [x, ...p]));

  it("never go in circles", () => expect(circles([], DOT_PROOFS)).toEqual([]));

  it.each(DOT_PROOFS)("$id accepts every logical order, and no other", (proof) => {
    expect(proofProblem(proof)).toBeNull();
    const right = permutations(proof.steps.map((s) => s.id)).filter((o) => isWhole(proof.steps, o));
    expect(right.map((o) => o.join(" ")).sort()).toEqual([...ORDERS[proof.id]].sort());
  });

  /** How many dots each step's picture should have. A step that isn't here shows only part of it. */
  const DOTS: Record<string, (n: number[]) => Record<string, number>> = {
    "odd-odd": ([a, b]) => ({ first: a, second: b, push: a + b, join: a + b, end: a + b }),
    "odd-even": ([a, b]) => ({ odd: a, even: b, push: a + b, alone: a + b, end: a + b }),
    "times-even": ([a, b]) => ({ row: b, copy: a * b, none: a * b, end: a * b }),
    "odd-times-odd": ([a, b]) => ({ row: b, copy: a * b, column: a * b, pair: a * b, end: a * b }),
    "three-in-a-row": ([m]) => ({ show: 3 * m, move: 3 * m, match: 3 * m, end: 3 * m }),
    "odd-squares": ([n]) => ({
      one: 1,
      bend: (n + 1) ** 2,
      "two-more": (n + 1) ** 2,
      next: (n + 1) ** 2,
      end: (n + 1) ** 2,
    }),
    stairs: ([n]) => ({
      build: (n * (n + 1)) / 2,
      copy: n * (n + 1),
      fit: n * (n + 1),
      length: n * (n + 1),
      end: n * (n + 1),
    }),
  };
  it.each(DOT_PROOFS)("$id draws the right number of dots, never two in one place", ({ id, sizes, steps, draw }) => {
    for (const numbers of sizes)
      for (const s of steps) {
        const { figure, bubbles } = draw(s.id, numbers);
        expect(figure.length, `${s.id} ${numbers}`).toBe(DOTS[id]([...numbers])[s.id]);
        expect(hasDuplicates(figure), `${s.id} ${numbers}`).toBe(false);
        expect(new Set(bubbles.map((b) => b.id)).size).toBe(bubbles.length);
      }
  });
  it("leaves dots over in the last picture only when the total is odd", () => {
    for (const { id, sizes, steps, draw } of DOT_PROOFS)
      for (const n of sizes) {
        const { figure, bubbles } = draw(steps.at(-1)!.id, n);
        const over = figure.length - bubbles.flatMap((b) => b.dots).length;
        expect(over).toBe(id === "odd-even" || id === "odd-times-odd" ? 1 : 0);
        if (/^(odd-odd|times-even)$/.test(id)) expect(bubbles.every((b) => b.dots.length === 2)).toBe(true);
      }
  });
});

const LEVELS = [1, 2, 3, 4, 5];
const everyKind = LEVELS.flatMap((level) =>
  ["build", "spot"].flatMap((mode) =>
    [1, 2, 3, 4, 5].flatMap((seed) => practice.generate({ seed, level, mode, count: 6 })),
  ),
);

describe("sets", () => {
  it("never use a proof or a claim twice", () => {
    for (let seed = 0; seed < 300; seed++)
      for (const level of LEVELS)
        for (const mode of ["build", "spot"]) {
          const ids = practice.generate({ seed, level, mode, count: 6 }).map((p) => ("claim" in p ? p.claim : p.proof));
          expect(new Set(ids).size, `${mode} ${level}, seed ${seed}`).toBe(6);
        }
  });
  it("put the bad step in different places", () => {
    for (const level of LEVELS) {
      const places = new Map<number, number>();
      let all = 0;
      for (let seed = 0; seed < 300; seed++)
        for (const p of practice.generate({ seed, level, mode: "spot", count: 6 }) as { lines: unknown[] }[]) {
          const at = [0, 1, 2, 3, 4, 5, 6].find((step) =>
            ["examples", "one-counter", "circular", "untrue", "unfit", "miscalculated"].some(
              (reason) => practice.check(p as ProofProblem, { spotted: { step, reason } as never }).correct,
            ),
          )!;
          places.set(at, (places.get(at) ?? 0) + 1);
          all++;
        }
      expect(Math.max(...places.values()) / all, `level ${level}: ${[...places]}`).toBeLessThan(0.55);
      expect(places.size).toBeGreaterThanOrEqual(3);
    }
  });
});

describe("share links", () => {
  it("bring back the same problem, and fit in one", () => {
    for (const p of everyKind) {
      const text = writeProblem(p);
      expect(text.length).toBeLessThanOrEqual(500);
      expect(readProblem(text)).toEqual(p);
    }
  });
  it("refuse anything else", () => {
    for (const text of ["", "{", "null", "3", "[]", "{}", '{"kind":"judge"}', '{"kind":"order","proof":"odd-odd"}'])
      expect(readProblem(text), text).toBeNull();
    for (const p of everyKind)
      for (const key of Object.keys(p))
        for (const bad of [null, 7, "x", [], ["x"], [[]], {}])
          expect(
            readProblem(JSON.stringify({ ...p, [key]: bad })),
            `${p.kind} ${key} ${JSON.stringify(bad)}`,
          ).toBeNull();
  });
  it("refuse a problem whose answer was changed", () => {
    const judge = {
      kind: "judge",
      claim: "double-bigger",
      numbers: [1, 2, 3],
      backings: ["proof", "examples", "claim", "unfit"],
    };
    expect(readProblem(JSON.stringify(judge))).toBeNull();
    const fine = {
      kind: "critique",
      proof: "odd-odd",
      numbers: [3, 5],
      lines: ["first", "second", "push", "x-tried", "end"],
      reasons: ["examples", "circular", "untrue"],
    };
    expect(readProblem(JSON.stringify(fine))).toEqual(fine);
    for (const change of [
      { lines: ["first", "second", "push", "join", "end"] },
      { lines: ["x-smallest", "second", "push", "x-tried", "end"] },
      { reasons: ["unfit", "circular", "untrue"] },
      { reasons: ["examples", "circular", "unfit"] },
    ])
      expect(readProblem(JSON.stringify({ ...fine, ...change }))).toBeNull();
  });
});

it("a classmate who decides from a reason isn't blamed twice", () => {
  const claim = CLAIMS.find((c) => c.id === "one-more")!;
  const lines = [{ tried: 2, ok: true }, { reason: "claim", so: "always" }, { so: "always" }] as const;
  expect(faults(claim, lines)).toEqual([null, "circular", null]);
  expect(lines.map((l) => lineSays(claim, l)).at(-1)).toBe("So the claim is always true.");
});
