import { describe, expect, it } from "vitest";
import { analyzeGrouping, FIGURE_NUMBERS, PATTERNS, type Issue, type PatternProblem } from "../../core/patterns";
import meta from "./meta";
import { strings } from "./strings";

const BANNED = /expression|equivalen|distribut|variable|formula|equation|\bterms?\b|\bfactor|coefficient/i;

const ISSUES: Issue[] = [
  { code: "ungrouped", figure: 1, count: 1 },
  { code: "overlap", figure: 1, count: 2 },
  { code: "outside", figure: 1, count: 1 },
  { code: "uneven", figure: 1, kind: "k1" },
  { code: "too-few-figures", kind: "k1" },
  { code: "not-steady", kind: "k1" },
  { code: "mismatch", kind: "k1" },
];
const PROBLEMS = ["figure-count", "unreadable", "off-grid", "empty", "too-many", "duplicate"].map(
  (code) => ({ code, figure: 1 }) as PatternProblem,
);

/** Every way each message can be filled in. Anything new that takes arguments has to be added here. */
const FILLED: Record<string, () => string[]> = {
  kindName: () => ["k1", "k2", "k3", "k4", "k5"].map(strings.kindName),
  figure: () => [strings.figure(1)],
  dot: () => [strings.dot(1, 1, []), strings.dot(1, 1, ["k1", "k2"])],
  "solve.question": () => [strings.solve.question("100")],
  "solve.answerLabel": () => [strings.solve.answerLabel("100")],
  "result.issue": () => ISSUES.map((i) => strings.result.issue(i, strings.kindName)),
  "result.words": () =>
    Object.values(PATTERNS).flatMap((p) =>
      p.exampleViews.map((v) => {
        const a = analyzeGrouping(
          FIGURE_NUMBERS.map((n) => p.figure(n)),
          FIGURE_NUMBERS.map((n) => v.build(n)),
          v.kinds,
        );
        return a.ok ? strings.result.words(a.kinds) : "";
      }),
    ),
  "result.value": () => [strings.result.value("100", "7")],
  "ways.defaultName": () => [strings.ways.defaultName(1)],
  "compare.title": () => [strings.compare.title("100")],
  "compare.pick": () => [strings.compare.pick(1)],
  "make.spot": () => [strings.make.spot(1, 1)],
  "make.problem": () => PROBLEMS.map(strings.make.problem),
};

function collect(node: unknown, path = ""): [string, string][] {
  if (typeof node === "string") return [[path, node]];
  if (typeof node === "function") {
    if (!FILLED[path]) throw new Error(`Add samples for strings.${path} to FILLED, so it gets checked`);
    return FILLED[path]().map((text) => [path, text]);
  }
  return Object.entries(node as object).flatMap(([k, v]) => collect(v, path ? `${path}.${k}` : k));
}

describe("strings", () => {
  const { naming, ...rest } = strings;

  it("keeps vocabulary out of everything but the naming panel", () => {
    const all = [...collect(rest), ["meta.title", meta.title], ["meta.description", meta.description]];
    expect(all.length).toBeGreaterThan(80);
    expect(all.filter(([, text]) => BANNED.test(text))).toEqual([]);
  });

  it("does name things in the naming panel", () => {
    const text = [naming.variable, naming.expression("a", "b"), naming.term, naming.equivalent, naming.distributive];
    for (const t of text) expect(t).toMatch(BANNED);
  });
});
