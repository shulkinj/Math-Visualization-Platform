/** Turns circled groups of dots into a rule in n, or explains gently why it can't yet. */
import { keyOf, type Dot, type Figure } from "./dots";
import * as F from "./frac";
import { add, evaluate, fit, mul, type Poly } from "./poly";

/** One circled group, in one figure. The same `kind` in another figure means the same kind of group. */
export interface Bubble {
  id: string;
  kind: string;
  dots: Figure;
}

export interface KindRule {
  id: string;
  /** How many groups of this kind figure n has. */
  count: Poly;
  /** How many dots are in each one. */
  size: Poly;
}

/** `figure` is the figure number, starting at 1. */
export type Issue =
  | { code: "ungrouped"; figure: number; count: number }
  | { code: "overlap"; figure: number; count: number }
  | { code: "outside"; figure: number; count: number }
  | { code: "uneven"; figure: number; kind: string }
  | { code: "too-few-figures"; kind: string }
  | { code: "not-steady"; kind: string }
  | { code: "mismatch"; kind: string };

export type Analysis = { ok: false; issues: Issue[] } | { ok: true; kinds: KindRule[]; total: Poly };

/** A kind has to show up in this many figures before we trust that it grows steadily. */
export const MIN_FIGURES = 3;

/**
 * `figures[i]` is figure i + 1, and `bubbles[i]` are its groups. The rule lists kinds in `kindOrder`.
 * Problems with the circles themselves are reported before problems with how they grow.
 */
export function analyzeGrouping(
  figures: readonly Figure[],
  bubbles: readonly (readonly Bubble[])[],
  kindOrder: readonly string[],
): Analysis {
  const shape = figures.flatMap((f, i) => shapeIssues(f, bubbles[i] ?? [], i + 1));
  if (shape.length > 0) return { ok: false, issues: shape };

  const used = new Set(bubbles.flat().map((b) => b.kind));
  const order = [...new Set([...kindOrder, ...used])].filter((k) => used.has(k));
  const issues: Issue[] = [];
  const kinds: KindRule[] = [];
  for (const id of order) {
    const rule = ruleFor(id, figures.length, bubbles);
    if ("code" in rule) issues.push(rule);
    else kinds.push(rule);
  }
  if (issues.length > 0) return { ok: false, issues };
  return { ok: true, kinds, total: kinds.reduce<Poly>((sum, k) => add(sum, mul(k.count, k.size)), []) };
}

function shapeIssues(figure: Figure, bubbles: readonly Bubble[], number: number): Issue[] {
  const issues: Issue[] = [];
  const times = new Map(figure.map((d) => [keyOf(d), 0]));
  let outside = 0;
  for (const d of bubbles.flatMap((b): readonly Dot[] => b.dots)) {
    const seen = times.get(keyOf(d));
    if (seen === undefined) outside++;
    else times.set(keyOf(d), seen + 1);
  }
  const counts = [...times.values()];
  const ungrouped = counts.filter((c) => c === 0).length;
  const overlap = counts.filter((c) => c > 1).length;
  if (ungrouped) issues.push({ code: "ungrouped", figure: number, count: ungrouped });
  if (overlap) issues.push({ code: "overlap", figure: number, count: overlap });
  if (outside) issues.push({ code: "outside", figure: number, count: outside });
  for (const kind of new Set(bubbles.map((b) => b.kind))) {
    const sizes = new Set(bubbles.filter((b) => b.kind === kind).map((b) => b.dots.length));
    if (sizes.size > 1) issues.push({ code: "uneven", figure: number, kind });
  }
  return issues;
}

function ruleFor(id: string, figureCount: number, bubbles: readonly (readonly Bubble[])[]): KindRule | Issue {
  const counts: [number, number][] = [];
  const sizes: [number, number][] = [];
  const totals: number[] = [];
  for (let i = 0; i < figureCount; i++) {
    const mine = (bubbles[i] ?? []).filter((b) => b.kind === id);
    totals.push(mine.reduce((sum, b) => sum + b.dots.length, 0));
    if (mine.length === 0) continue;
    counts.push([i + 1, mine.length]);
    sizes.push([i + 1, mine[0].dots.length]);
  }
  if (counts.length < MIN_FIGURES) return { code: "too-few-figures", kind: id };
  // One point fewer than we have, so at least one figure always confirms the fit.
  const maxDeg = Math.min(2, counts.length - 2);
  const count = fit(counts, maxDeg);
  const size = fit(sizes, maxDeg);
  if (!count || !size) return { code: "not-steady", kind: id };
  // The rule has to work in every figure, even where this kind is missing: 3 groups of n - 1 is 0 dots in figure 1.
  const product = mul(count, size);
  const fits = totals.every((t, i) => F.eq(evaluate(product, i + 1), F.make(t)));
  return fits ? { id, count, size } : { code: "mismatch", kind: id };
}

const dots = (n: number) => `${n} dot${n === 1 ? "" : "s"}`;

/** What to tell a student. Never gives away a count for the whole figure, or a rule. */
export function issueMessage(issue: Issue, kindName: (id: string) => string = (id) => id): string {
  switch (issue.code) {
    case "ungrouped":
      return `Figure ${issue.figure} still has ${dots(issue.count)} outside your groups.`;
    case "overlap":
      return `In figure ${issue.figure}, ${dots(issue.count)} ${issue.count === 1 ? "is" : "are"} in more than one group, so ${issue.count === 1 ? "it" : "they"} would get counted twice.`;
    case "outside":
      return `A group in figure ${issue.figure} reaches outside the picture.`;
    case "uneven":
      return `In figure ${issue.figure}, the ${kindName(issue.kind)} groups aren't all the same size. Would another color help?`;
    case "too-few-figures":
      return `The ${kindName(issue.kind)} groups show up in only a couple of figures. Can you see the same kind of group in more of them?`;
    case "not-steady":
      return `The ${kindName(issue.kind)} groups don't change in a steady way from figure to figure. What would they look like in figure 5?`;
    case "mismatch":
      return `The ${kindName(issue.kind)} groups work in some figures but not in all of them. Look again at the figure where they're different.`;
  }
}
