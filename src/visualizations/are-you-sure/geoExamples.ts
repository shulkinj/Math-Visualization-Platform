import type { FactId } from "./facts";
import type { FlawKind } from "./flaws";
import { geoProofOf } from "./geoProofs";
import type { ProofResponse, ProveProblem, ReviewProblem } from "./practice";

/*
 * Levels 3 to 5, worked out by hand for practice.examples.ts: every logical order and every reason written out, and bad
 * steps found by reading the words. practice.ts follows each step's needs instead.
 */

const permute = (list: string[]): string[][] =>
  list.length < 2 ? [list] : list.flatMap((x) => permute(list.filter((y) => y !== x)).map((p) => [x, ...p]));
/**
 * The orders of groups that go one after another, with the steps of each group in any order. The steps in `loose` can
 * go anywhere among them. The steps in `tail` come after everything.
 */
function ways(groups: string, tail: string, loose = ""): string[] {
  let all: string[][] = groups
    .split(" | ")
    .reduce<string[][]>((done, g) => done.flatMap((d) => permute(g.split(" ")).map((p) => [...d, ...p])), [[]]);
  if (loose)
    all = all.flatMap((o) => Array.from({ length: o.length + 1 }, (_, i) => [...o.slice(0, i), loose, ...o.slice(i)]));
  return all.map((o) => [...o, ...tail.split(" ")].join(" "));
}

/** Every logical order of each geometry proof. */
export const GEO_ORDERS: Record<string, string[]> = {
  opposite: ways("left right", "same end"),
  alternate: ways("told | slide", "end", "across"),
  "alternate-back": ways("told across", "same end"),
  "same-side": ways("told | alt", "end", "line"),
  halves: ways("first second line", "put end"),
  "both-square": ways("one two", "same end"),
  "on-bisector": ways("half right shared", "cong end"),
  triangle: ways("draw | one two line", "end"),
  outside: ways("all line", "same end"),
  third: ways("one two | same", "end", "told"),
  "same-sides": ways("draw | shared", "cong end", "told"),
  "same-angles": [
    "draw told third shared cong end",
    "told draw third shared cong end",
    "draw told shared third cong end",
    "told draw shared third cong end",
    "draw shared told third cong end",
  ],
  "right-two": ways("told all", "put end"),
  sixty: ways("one two all", "put end"),
  sides: ways("draw | one two shared", "cong end"),
  corners: ways("one two", "same end"),
  diagonals: ways("one two side", "cong end"),
  "test-sides": ways("draw | shared", "cong parts end", "told"),
  "test-pair": ways("draw | one shared", "cong parts end", "told"),
  rectangle: ways("right side shared", "cong end"),
  rhombus: ways("told half shared | cong | same", "end", "line"),
};

/** The reasons to choose at level 5. */
export const GEO_REASONS: Record<string, Record<string, FactId>> = {
  sides: { one: "alternate", two: "alternate", cong: "asa", end: "parts" },
  corners: { one: "same-side", two: "same-side" },
  diagonals: { one: "alternate", two: "alternate", side: "sides", cong: "asa", end: "parts" },
  "test-sides": { cong: "sss", parts: "parts", end: "alternate-back" },
  "test-pair": { one: "alternate", cong: "sas", parts: "parts", end: "alternate-back" },
  rectangle: { side: "sides", cong: "sas", end: "parts" },
  rhombus: { half: "diagonals", cong: "sss", same: "parts", line: "straight" },
};

/** Which proofs each reason would be going in a circle for: the claim itself, or a fact that already assumes it. */
const CIRCULAR: Record<string, RegExp> = {
  opposite: /^Opposite angles are/,
  alternate: /^Alternate angles/,
  "alternate-back": /parallel if their alternate|^Parallel lines make/,
  "same-side": /^Same-side/,
  halves: /cut them in half/,
  "both-square": /same line are parallel|^Parallel lines make/,
  "on-bisector": /every point on it/,
  triangle: /^A triangle's angles add/,
  outside: /outside angle/,
  third: /third angles/,
  "same-sides": /^Equal sides/,
  "same-angles": /^Equal angles/,
  "right-two": /two smaller angles/,
  sixty: /all 60°/,
  sides: /^Opposite sides of/,
  corners: /^Opposite corners/,
  diagonals: /cut each other in half/,
  "test-sides": /if its opposite sides are equal|^Alternate angles/,
  "test-pair": /equal and parallel|^Alternate angles/,
  rectangle: /rectangle's diagonals/,
  rhombus: /meet at 90°/,
};
/** Reasons that are false, whatever the figure. */
const FALSE_REASONS =
  /^(Any (two|three|four) angles|A line makes equal angles with every|Angles that touch at a point|Two angles that touch|Triangles that (share|touch)|All triangles have|Any two corners|Two lines that cross|Every triangle has two equal|A diagonal always|Corners next to|All four sides of a (parallelogram|rectangle)|A parallelogram's diagonals are always)/;
/** Reasons that are true, but explain nothing about their step. */
const BESIDE_THE_POINT =
  /(is in both totals|less than 180°|^The same line crosses|^There are (three|four) angles|^\[a\] and \[b\] touch|^All three angles are at|is inside|is the biggest angle|^A triangle has three|^\[\w+\] and \[\w+\] are parallel|^The triangles share|^Both angles are at)/;

export function flawInReason(proof: string, because: string): FlawKind | null {
  if (/^We measured/.test(because)) return "examples";
  if (FALSE_REASONS.test(because)) return "untrue";
  if (BESIDE_THE_POINT.test(because)) return "unfit";
  return CIRCULAR[proof].test(because) ? "circular" : null;
}

/** A step was left out. The first line that never comes before it, in any logical order, is the one that needs it. */
export function missingStep(orders: string[][], lines: readonly string[]): { step: number; reason: FlawKind }[] {
  const gap = orders[0].find((s) => !lines.includes(s))!;
  const step = lines.findIndex((l) => orders.every((o) => o.indexOf(l) > o.indexOf(gap)));
  return [{ step, reason: "skipped" }];
}

const becauseOf = (proof: string, id: string) => {
  const { steps, flaws } = geoProofOf(proof)!;
  return [...steps, ...flaws].find((s) => s.id === id)!.because;
};
/** The bad step and why. A step that rightly uses a fact, such as alternate angles, isn't blamed for it. */
export function findGeoFlaw({ proof, lines }: ReviewProblem): { step: number; reason: FlawKind }[] {
  const orders = GEO_ORDERS[proof].map((o) => o.split(" "));
  const right = new Set(orders[0]);
  if (lines.length < right.size) return missingStep(orders, lines);
  return lines.flatMap((id, step) => {
    const reason = right.has(id) ? null : flawInReason(proof, becauseOf(proof, id));
    return reason ? [{ step, reason }] : [];
  });
}

const FIVE = Object.keys(GEO_REASONS);
export const levelOf = (proof: string) => Math.floor(Object.keys(GEO_ORDERS).indexOf(proof) / 7) + 3;

/** The cards in this order, with the right reasons unless told otherwise. */
function say({ proof, cards }: ProveProblem, ids: string[], reasons: Record<string, FactId> = {}): ProofResponse {
  const order = ids.map((id) => cards.indexOf(id));
  if (!FIVE.includes(proof)) return { order };
  const right: Record<string, FactId> = { ...GEO_REASONS[proof], ...reasons };
  // A card that doesn't belong asks for a reason too, and any will do.
  return { order, because: ids.map((id) => right[id] ?? (id.startsWith("x") ? "parts" : null)) };
}

export const solveProof = (p: ProveProblem): ProofResponse => say(p, GEO_ORDERS[p.proof].at(-1)!.split(" "));

export function wrongProofs(p: ProveProblem): { response: ProofResponse; mistake: string | null }[] {
  const right = GEO_ORDERS[p.proof][0].split(" ");
  const last = right.length - 1;
  const swapped = [...right.slice(0, -2), right[last], right[last - 1]];
  const extra = p.cards.find((c) => !right.includes(c));
  const kind = extra && flawInReason(p.proof, becauseOf(p.proof, extra));
  const mistake = { examples: "measured-examples", circular: "used-the-goal", untrue: "false-step" }[
    kind as "examples" | "circular" | "untrue"
  ];
  const reasons = GEO_REASONS[p.proof];
  return [
    { response: say(p, [...right].reverse()), mistake: "step-too-early" },
    { response: say(p, swapped), mistake: "step-too-early" },
    { response: say(p, right.slice(0, -1)), mistake: null },
    { response: say(p, [...right.slice(0, -1), right[0]]), mistake: null },
    { response: { order: right.map((_, i) => 11 - i) }, mistake: null },
    // The card that doesn't belong, first and in place of each step.
    ...(extra
      ? right.map((_, i) => ({
          response: say(
            p,
            right.map((id, j) => (i === j ? extra : id)),
          ),
          mistake,
        }))
      : []),
    ...(reasons
      ? [
          { response: { order: right.map((id) => p.cards.indexOf(id)) }, mistake: null }, // no reasons at all
          ...Object.keys(reasons).flatMap((id) => [
            { response: say(p, right, { [id]: p.proof as FactId }), mistake: "used-the-goal" },
            { response: say(p, right, { [id]: "places" }), mistake: "wrong-reason" },
          ]),
        ]
      : [
          {
            response: { order: right.map((id) => p.cards.indexOf(id)), because: right.map(() => null) },
            mistake: null,
          },
        ]),
  ];
}

export function geoMisfit(p: ProveProblem | ReviewProblem, level: number): string | null {
  if (levelOf(p.proof) !== level) return "the wrong level";
  if (p.kind === "review") return null;
  const steps = GEO_ORDERS[p.proof][0].split(" ");
  if (GEO_ORDERS[p.proof].some((o) => p.cards.join(" ").startsWith(o))) return "already in order";
  if (!steps.every((s) => p.cards.includes(s))) return "a step is missing";
  return p.cards.length === steps.length + (level > 3 ? 1 : 0) ? null : "the wrong number of cards";
}
