import { describe, expect, it } from "vitest";
import {
  analyzeGrouping,
  decodePattern,
  differenceRows,
  dot,
  encodePattern,
  explainEquivalence,
  exprTex,
  F,
  FIGURE_NUMBERS,
  hasDuplicates,
  inferTruth,
  issueMessage,
  keyOf,
  line,
  linksOf,
  neighborOf,
  neverRunsOut,
  P,
  PATTERNS,
  words,
  type Bubble,
  type Direction,
  type Dot,
  type Figure,
  type Issue,
  type KindRule,
  type Pattern,
} from ".";

const { poly } = P;
const all: Pattern[] = Object.values(PATTERNS);
const fitCounts = (counts: number[], maxDeg = 2) =>
  P.fit(
    counts.map((c, i) => [i + 1, c] as const),
    maxDeg,
  );
const rule = (count: P.Poly, size: P.Poly, id = "k1"): KindRule => ({ id, count, size });

function analyzeView(p: Pattern, index: number) {
  const v = p.exampleViews[index];
  const result = analyzeGrouping(
    FIGURE_NUMBERS.map((n) => p.figure(n)),
    FIGURE_NUMBERS.map((n) => v.build(n)),
    v.kinds,
  );
  if (!result.ok) throw new Error(JSON.stringify(result.issues));
  return result;
}

describe("poly", () => {
  it("fits the counts exactly, or not at all", () => {
    expect(P.toTex(fitCounts([4, 7, 10, 13])!)).toBe("3n+1");
    expect(P.toTex(fitCounts([8, 12, 16, 20])!)).toBe("4n+4");
    expect(P.toTex(fitCounts([2, 6, 12, 20])!)).toBe("n^2+n");
    expect(P.equal(fitCounts([5, 5, 5, 5])!, poly(5))).toBe(true);
    expect(fitCounts([1, 2, 4, 8])).toBeNull();
    expect(fitCounts([2, 6, 12, 20], 1)).toBeNull();
  });

  it("won't guess from too few points", () => {
    expect(P.fit([[1, 4]], 1)).toBeNull();
    expect(P.fit([], 0)).toBeNull();
  });

  it("writes polynomials highest power first", () => {
    expect(P.toTex(poly(-3, 3))).toBe("3n-3");
    expect(P.toTex(poly(5, -1))).toBe("-n+5");
    expect(P.toTex(poly())).toBe("0");
    expect(P.toTex(fitCounts([1, 3, 6, 10])!)).toBe("\\frac{1}{2}n^2+\\frac{1}{2}n");
  });

  it("evaluates exactly, however big n is", () => {
    const triangle = fitCounts([1, 3, 6, 10])!;
    expect(P.evaluate(triangle, 100)).toEqual(F.make(5050));
    expect(P.evaluateBig(triangle, 1_000_000)).toEqual({ num: 500000500000n, den: 1n });
    expect(P.evaluateBig(poly(1, 0, 0, 0, 1), 1_000_000).num).toBe(10n ** 24n + 1n);
  });
});

describe("dots", () => {
  it("lets the arrow keys reach every dot from the first", () => {
    for (const p of all) {
      const figure = p.figure(4);
      const reached = new Map([[keyOf(figure[0]), figure[0]]]);
      for (const d of reached.values())
        for (const dir of ["left", "right", "up", "down"] as Direction[]) {
          const next = neighborOf(figure, d, dir);
          if (next) reached.set(keyOf(next), next);
        }
      expect(reached.size).toBe(figure.length);
    }
  });

  it("ties a scattered group together with the fewest bridges", () => {
    const corners = [dot(0, 0), dot(5, 0), dot(5, 5), dot(0, 5)];
    expect(linksOf(corners).near).toHaveLength(0);
    expect(linksOf(corners).bridges).toHaveLength(3);
    expect(linksOf(line(0, 0, 1, 0, 4))).toMatchObject({ bridges: [] });
  });
});

describe("built-in patterns", () => {
  it("has the right number of dots, with none on top of each other", () => {
    for (let n = 1; n <= 10; n++) {
      expect(PATTERNS.arms.figure(n)).toHaveLength(3 * n + 1);
      expect(PATTERNS.ring.figure(n)).toHaveLength(4 * n + 4);
      expect(PATTERNS.rectangle.figure(n)).toHaveLength(n * (n + 1));
      for (const p of all) expect(hasDuplicates(p.figure(n))).toBe(false);
    }
  });

  it("knows figure 100", () => {
    expect(all.map((p) => P.evaluate(p.truth, 100).n)).toEqual([301, 404, 10100]);
  });

  const cases: [Pattern, number, string, string][] = [
    [PATTERNS.arms, 0, "1 + 3n", "1 dot + 3 groups of n dots"],
    [PATTERNS.arms, 1, "4 + 3(n-1)", "4 dots + 3 groups of (n − 1) dots"],
    [PATTERNS.arms, 2, "(2n+1) + n", "(2n + 1) dots + n dots"],
    [PATTERNS.ring, 0, "4 + 4n", "4 dots + 4 groups of n dots"],
    [PATTERNS.ring, 1, "4(n+1)", "4 groups of (n + 1) dots"],
    [PATTERNS.ring, 2, "2(n+2) + 2n", "2 groups of (n + 2) dots + 2 groups of n dots"],
    [PATTERNS.rectangle, 0, "n(n+1)", "n groups of (n + 1) dots"],
    [PATTERNS.rectangle, 1, "n^2 + n", "n² dots + n dots"],
    [PATTERNS.rectangle, 2, "(n+1)n", "(n + 1) groups of n dots"],
  ];
  it.each(cases)("$id view $1 reads as $2", (p, index, tex, text) => {
    const result = analyzeView(p, index);
    expect(p.exampleViews[index].name).toBe(tex);
    expect(exprTex(result.kinds)).toBe(tex);
    expect(words(result.kinds)).toBe(text);
    expect(P.equal(result.total, p.truth)).toBe(true);
  });
});

describe("analyzeGrouping", () => {
  const figures = FIGURE_NUMBERS.map((n) => PATTERNS.arms.figure(n));
  const good = () => FIGURE_NUMBERS.map((n) => PATTERNS.arms.exampleViews[0].build(n));
  const issuesOf = (figs: readonly Figure[], bubbles: Bubble[][], order = ["k1", "k2"]): Issue[] => {
    const r = analyzeGrouping(figs, bubbles, order);
    return r.ok ? [] : r.issues;
  };
  const single = (groups: Dot[][][]): [Figure[], Bubble[][]] => [
    groups.map((g) => g.flat()),
    groups.map((g) => g.map((dots, i) => ({ id: String(i), kind: "k1", dots }))),
  ];

  it("counts dots that aren't in a group", () => {
    const b = good();
    b[2] = b[2].slice(1);
    expect(issuesOf(figures, b)).toEqual([{ code: "ungrouped", figure: 3, count: 1 }]);
  });

  it("rejects a dot in two groups", () => {
    const b = good();
    b[1].push({ id: "extra", kind: "k1", dots: [dot(1, 0)] });
    expect(issuesOf(figures, b)).toEqual([{ code: "overlap", figure: 2, count: 1 }]);
  });

  it("rejects dots that aren't in the figure", () => {
    const b = good();
    b[0].push({ id: "extra", kind: "k1", dots: [dot(9, 9)] });
    expect(issuesOf(figures, b)).toEqual([{ code: "outside", figure: 1, count: 1 }]);
  });

  it("names the kind and figure when groups of one kind differ in size", () => {
    const b = good().map((bs) => bs.map((x) => ({ ...x, kind: "k1" })));
    // Figure 1 is four single dots, so it's fine there.
    expect(issuesOf(figures, b)).toEqual([2, 3, 4].map((figure) => ({ code: "uneven", figure, kind: "k1" })));
  });

  it("needs a kind in at least three figures", () => {
    const b = good();
    b[2] = b[2].map((x) => (x.kind === "k1" ? { ...x, kind: "k3" } : x));
    b[3] = b[3].map((x) => (x.kind === "k1" ? { ...x, kind: "k3" } : x));
    expect(issuesOf(figures, b)).toEqual([
      { code: "too-few-figures", kind: "k1" },
      { code: "too-few-figures", kind: "k3" },
    ]);
  });

  it("notices a kind with no steady change", () => {
    const [figs, b] = single([1, 2, 4, 8].map((s) => [line(0, 0, 1, 0, s)]));
    expect(issuesOf(figs, b)).toEqual([{ code: "not-steady", kind: "k1" }]);
  });

  it("checks the rule even where the kind is missing", () => {
    // Groups of n in figures 2 to 4 would mean 1 dot in figure 1 too, but figure 1 has none.
    const figs = [[dot(0, 5)], ...[2, 3, 4].map((n) => [dot(0, 5), ...line(0, 0, 1, 0, n)])];
    const b = figs.map((f): Bubble[] => [
      { id: "a", kind: "k1", dots: [f[0]] },
      ...(f.length > 1 ? [{ id: "b", kind: "k2", dots: f.slice(1) }] : []),
    ]);
    expect(issuesOf(figs, b)).toEqual([{ code: "mismatch", kind: "k2" }]);
  });

  it("accepts any other valid grouping, such as one big group or all single dots", () => {
    const whole = analyzeGrouping(...single(figures.map((f) => [[...f]])), ["k1"]);
    const singles = analyzeGrouping(...single(figures.map((f) => f.map((d) => [d]))), ["k1"]);
    for (const r of [whole, singles]) expect(r.ok && exprTex(r.kinds)).toBe("3n+1");
  });

  it("has a message for every issue that names the color, not the id", () => {
    const issues: Issue[] = [
      { code: "uneven", figure: 2, kind: "k1" },
      { code: "too-few-figures", kind: "k1" },
      { code: "not-steady", kind: "k1" },
      { code: "mismatch", kind: "k1" },
    ];
    for (const i of issues) expect(issueMessage(i, () => "gold")).toMatch(/gold/);
    expect(issueMessage({ code: "ungrouped", figure: 3, count: 1 })).toMatch(/figure 3 still has 1 dot /i);
  });
});

describe("format", () => {
  it("keeps products readable", () => {
    expect(exprTex([rule(poly(2), poly(3))])).toBe("6");
    expect(exprTex([rule(poly(-1, 1), poly(3))])).toBe("3(n-1)");
    expect(exprTex([rule(P.N, P.N)])).toBe("n \\cdot n");
    expect(exprTex([rule(poly(3), poly(0, 2))])).toBe("3 \\cdot 2n");
    expect(exprTex([rule(poly(1, 1), poly(2, 1))])).toBe("(n+1)(n+2)");
    expect(exprTex([rule(poly(1, 2), poly(1)), rule(P.N, poly(1), "k2")])).toBe("(2n+1) + n");
  });

  it("explains why two rules agree", () => {
    const kinds = (p: Pattern, i: number) => analyzeView(p, i).kinds;
    const arms = explainEquivalence(kinds(PATTERNS.arms, 1), kinds(PATTERNS.arms, 0));
    expect(arms).toEqual({ a: ["4 + 3(n-1)", "4 + 3n - 3", "3n + 1"], b: ["1 + 3n", "3n + 1"] });
    const ring = explainEquivalence(kinds(PATTERNS.ring, 2), kinds(PATTERNS.ring, 1));
    expect(ring.a).toEqual(["2(n+2) + 2n", "2n + 4 + 2n", "4n + 4"]);
    for (const p of all) {
      const finals = p.exampleViews.map((_, i) => explainEquivalence(kinds(p, i), kinds(p, 0)).a.at(-1));
      expect(new Set(finals).size).toBe(1);
    }
  });

  it("multiplies out two sums, and never repeats a line", () => {
    const { a, b } = explainEquivalence([rule(poly(1, 1), poly(2, 1))], [rule(poly(1), poly(1, 3))]);
    expect(a).toEqual(["(n+1)(n+2)", "n^2 + 2n + n + 2", "n^2 + 3n + 2"]);
    expect(b).toEqual(["3n + 1"]);
  });
});

describe("authoring", () => {
  const custom = [1, 2, 3, 4].map((n) => line(0, 0, 1, 0, n));
  const decodes = (text: string) => decodePattern(text).ok;

  it("round-trips", () => {
    const text = encodePattern(custom);
    expect(text).toBe("00|0010|001020|00102030");
    expect(decodePattern(text)).toEqual({ ok: true, figures: custom });
  });

  it("rejects bad input", () => {
    expect(decodes("")).toBe(false);
    expect(decodes("00|0010|001020")).toBe(false);
    expect(decodes("00||001020|00")).toBe(false);
    expect(decodes("00|0010|00102|00")).toBe(false);
    expect(decodes("00|0010|0a|00")).toBe(false);
    expect(decodes("00|0000|00|00")).toBe(false);
    const many = Array.from({ length: 41 }, (_, i) => `${i % 10}${Math.floor(i / 10)}`);
    expect(decodes(`00|00|00|${many.slice(0, 40).join("")}`)).toBe(true);
    expect(decodes(`00|00|00|${many.join("")}`)).toBe(false);
    expect(() => encodePattern([...custom.slice(0, 3), [dot(10, 0)]])).toThrow(/off-grid/);
  });

  it("infers the rule behind the counts", () => {
    const withCounts = (counts: number[]) => counts.map((c) => line(0, 0, 1, 0, c));
    expect(inferTruth(custom)).toMatchObject({ kind: "linear", differences: [[1, 1, 1], [0, 0], [0]] });
    expect(inferTruth(withCounts([1, 3, 6, 10]))?.kind).toBe("quadratic");
    expect(inferTruth(withCounts([5, 5, 5, 5]))?.kind).toBe("constant");
    expect(inferTruth(withCounts([1, 2, 4, 8]))).toBeNull();
    expect(differenceRows([1, 2, 4, 8])).toEqual([[1, 2, 4], [1, 2], [1]]);
  });

  it("spots a shrinking pattern that runs out", () => {
    expect(neverRunsOut(poly(13, -3), 4)).toBe(true);
    expect(neverRunsOut(poly(13, -3), 5)).toBe(false);
    expect(neverRunsOut(poly(1, 3), 1000)).toBe(true);
  });
});
