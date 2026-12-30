import type { Flaw, Proof, ProofStep } from "../../core/proofs";
import type { DrawingId } from "./drawings";
import { factSays, type FactId } from "./facts";
import type { FlawKind } from "./flaws";

/*
 * Levels 3 to 5: proofs about lines, triangles and four-sided shapes. Letters go in brackets: "[a] = [b]" are angles,
 * "[AB]" is a side and "[ABC]" is a triangle. So a problem can change the letters, and the figure can show what a step
 * is about.
 */

export interface GeoStep extends ProofStep {
  because: string;
  uses?: readonly FactId[];
}
export interface GeoFlaw extends Flaw<FlawKind> {
  because: string;
  /** What it says is false even without its reason. It's only a card that doesn't belong: see `forReview`. */
  bare?: true;
}
export interface GeoProof extends Proof<FlawKind> {
  id: DrawingId & FactId;
  proves: FactId;
  level: 3 | 4 | 5;
  /** What we're told about the figure. */
  told: string;
  /** The goal, in this figure's letters. */
  target: string;
  steps: readonly GeoStep[];
  flaws: readonly GeoFlaw[];
  /** Level 5: reasons that don't fit any step. The goal itself is one too. */
  lures: readonly FactId[];
  /** Steps a classmate can leave out, so that exactly one other step is missing what it needs. */
  gaps: readonly string[];
}

const TOLD = "We're told this";
const SHARED = "The two triangles share it";
const MEASURED = "We measured it in three drawings, and it was true every time";

/** A step with a known fact as its reason. */
const by = (id: string, says: string, fact: FactId, ...needs: string[]): GeoStep => ({
  id,
  says,
  because: factSays(fact),
  uses: [fact],
  needs,
});
/** A step with a reason of its own. */
const step = (id: string, says: string, because: string, ...needs: string[]): GeoStep => ({
  id,
  says,
  because,
  needs,
});

type Wrong = [insteadOf: string, kind: "untrue" | "unfit" | "circular", because: string, bareSays?: string];

function proof(
  level: 3 | 4 | 5,
  id: DrawingId & FactId,
  told: string,
  target: string,
  steps: readonly GeoStep[],
  wrong: readonly Wrong[],
  lures: readonly FactId[] = [],
  /** Added last, so the others keep their ids. */
  more: readonly Wrong[] = [],
): GeoProof {
  const saysOf = (s: string) => steps.find((x) => x.id === s)!.says;
  const last = steps.at(-1)!.id;
  // Every proof can go wrong by measuring, or by using what it's proving.
  const all: readonly (Wrong | [string, "examples", string])[] = [
    ...wrong,
    [last, "examples", MEASURED],
    [last, "circular", factSays(id)],
    ...more,
  ];
  const flaws = all.map(([insteadOf, kind, because, bareSays], i): GeoFlaw => ({
    id: `x${i + 1}`,
    insteadOf,
    kind,
    because,
    says: bareSays ?? saysOf(insteadOf),
    ...(bareSays ? { bare: true } : {}),
  }));
  const gaps = steps.filter((s) => s.uses && steps.filter((x) => x.needs.includes(s.id)).length === 1).map((s) => s.id);
  return { id, proves: id, level, goal: factSays(id), told, target, steps, flaws, lures, gaps };
}

const TOUCH = "Any two angles that touch add to 180°";
const CROSS = "A line makes equal angles with every line it crosses";
const SHARING = "Triangles that share a side are always congruent";

const LINES: readonly GeoProof[] = [
  proof(
    3,
    "opposite",
    "Two straight lines cross.",
    "[a] = [c]",
    [
      by("left", "[a] + [b] = 180°", "straight"),
      by("right", "[c] + [b] = 180°", "straight"),
      step("same", "[a] + [b] = [c] + [b]", "Both totals are 180°", "left", "right"),
      step("end", "[a] = [c]", "Take [b] away from both sides", "same"),
    ],
    [
      ["left", "untrue", TOUCH],
      ["same", "unfit", "[b] is in both totals"],
    ],
  ),
  proof(
    3,
    "alternate",
    "A line crosses two parallel lines.",
    "[b] = [c]",
    [
      step("told", "The two lines are parallel", TOLD),
      by("slide", "[a] = [c]", "places", "told"),
      by("across", "[a] = [b]", "opposite"),
      step("end", "[b] = [c]", "Both are equal to [a]", "slide", "across"),
    ],
    [
      ["slide", "untrue", CROSS],
      ["across", "unfit", "[a] and [b] are both less than 180°"],
    ],
  ),
  proof(
    3,
    "alternate-back",
    "A line crosses two other lines, and [b] = [c].",
    "the two lines are parallel",
    [
      step("told", "[b] = [c]", TOLD),
      by("across", "[a] = [b]", "opposite"),
      step("same", "[a] = [c]", "Both are equal to [b]", "told", "across"),
      by("end", "The two lines are parallel", "places-back", "same"),
    ],
    [
      ["across", "untrue", "Angles that touch at a point are always equal"],
      ["same", "circular", factSays("places")],
      ["same", "unfit", "The same line crosses both lines"],
    ],
  ),
  proof(
    3,
    "same-side",
    "A line crosses two parallel lines.",
    "[b] + [c] = 180°",
    [
      step("told", "The two lines are parallel", TOLD),
      by("alt", "[a] = [c]", "alternate", "told"),
      by("line", "[a] + [b] = 180°", "straight"),
      step("end", "[c] + [b] = 180°", "Put [c] in place of [a]", "alt", "line"),
    ],
    [
      ["alt", "untrue", CROSS],
      ["alt", "unfit", "The same line crosses both lines"],
      ["line", "untrue", TOUCH],
    ],
  ),
  proof(
    3,
    "halves",
    "Two angles make a straight line. Each one is cut in half, so there are four angles.",
    "[b] + [c] = 90°",
    [
      step("first", "[a] = [b]", "Together they make one angle, and it's cut in half"),
      step("second", "[c] = [d]", "Together they make the other angle, and it's cut in half"),
      by("line", "[a] + [b] + [c] + [d] = 180°", "straight"),
      step(
        "put",
        "[b] + [b] + [c] + [c] = 180°",
        "Put [b] in place of [a], and [c] in place of [d]",
        "first",
        "second",
        "line",
      ),
      step("end", "[b] + [c] = 90°", "Take half of both sides", "put"),
    ],
    [
      ["first", "untrue", "Two angles that touch are always equal"],
      ["line", "untrue", "Any four angles that touch add to 180°"],
      ["put", "unfit", "There are four angles in all"],
    ],
  ),
  proof(
    3,
    "both-square",
    "Two lines each make a 90° angle with a third line.",
    "the two lines are parallel",
    [
      step("one", "[a] = 90°", TOLD),
      step("two", "[b] = 90°", TOLD),
      step("same", "[a] = [b]", "Both are 90°", "one", "two"),
      by("end", "The two lines are parallel", "places-back", "same"),
    ],
    [
      ["same", "unfit", "The same line crosses both lines"],
      ["same", "untrue", CROSS],
      ["same", "circular", factSays("places")],
    ],
  ),
  proof(
    3,
    "on-bisector",
    "[CD] cuts side [AB] in half and makes 90° angles with it.",
    "[CA] = [CB]",
    [
      step("half", "[AD] = [BD]", "[CD] cuts [AB] in half"),
      step("right", "[a] = [b]", "Both are 90°"),
      step("shared", "Both triangles have side [CD]", SHARED),
      by("cong", "Triangles [ADC] and [BDC] are congruent", "sas", "half", "right", "shared"),
      by("end", "[CA] = [CB]", "parts", "cong"),
    ],
    [
      ["right", "unfit", "[a] and [b] touch"],
      ["cong", "untrue", SHARING],
    ],
  ),
];

const TRIANGLES: readonly GeoProof[] = [
  proof(
    4,
    "triangle",
    "[ABC] is any triangle.",
    "[a] + [b] + [c] = 180°",
    [
      step("draw", "Draw a line through [A] that is parallel to [BC]", "You can always draw one"),
      by("one", "[d] = [b]", "alternate", "draw"),
      by("two", "[e] = [c]", "alternate", "draw"),
      by("line", "[d] + [a] + [e] = 180°", "straight", "draw"),
      step("end", "[b] + [a] + [c] = 180°", "Put [b] in place of [d], and [c] in place of [e]", "one", "two", "line"),
    ],
    [
      ["one", "untrue", "Two angles that touch are always equal", "[d] = [a]"],
      ["line", "untrue", "Any three angles that touch add to 180°"],
      ["line", "unfit", "All three angles are at [A]"],
    ],
    [],
    [["one", "untrue", CROSS]],
  ),
  proof(
    4,
    "outside",
    "One side of triangle [ABC] is made longer. That makes an outside angle, [d].",
    "[a] + [b] = [d]",
    [
      by("all", "[a] + [b] + [c] = 180°", "triangle"),
      by("line", "[c] + [d] = 180°", "straight"),
      step("same", "[a] + [b] + [c] = [c] + [d]", "Both totals are 180°", "all", "line"),
      step("end", "[a] + [b] = [d]", "Take [c] away from both sides", "same"),
    ],
    [
      ["all", "untrue", "Any three angles add to 180°"],
      ["line", "untrue", TOUCH],
      ["same", "unfit", "[c] is in both totals"],
    ],
  ),
  proof(
    4,
    "third",
    "Two triangles have [a] = [d] and [b] = [e].",
    "[c] = [f]",
    [
      step("told", "[a] = [d] and [b] = [e]", TOLD),
      by("one", "[a] + [b] + [c] = 180°", "triangle"),
      by("two", "[d] + [e] + [f] = 180°", "triangle"),
      step("same", "[a] + [b] + [c] = [d] + [e] + [f]", "Both totals are 180°", "one", "two"),
      step("end", "[c] = [f]", "Take the equal angles away from both sides", "told", "same"),
    ],
    [
      ["one", "untrue", "Any three angles add to 180°"],
      ["same", "untrue", "All triangles have the same three angles"],
      ["same", "unfit", "There are three angles on each side"],
    ],
  ),
  proof(
    4,
    "same-sides",
    "In triangle [ABC], sides [AB] and [AC] are equal.",
    "[a] = [b]",
    [
      step("draw", "Draw [AD] so that [c] = [d]", "You can cut any angle in half"),
      step("told", "[AB] = [AC]", TOLD),
      step("shared", "Both triangles have side [AD]", SHARED, "draw"),
      by("cong", "Triangles [ABD] and [ACD] are congruent", "sas", "draw", "told", "shared"),
      by("end", "[a] = [b]", "parts", "cong"),
    ],
    [
      ["shared", "unfit", "[AD] is inside triangle [ABC]"],
      ["cong", "untrue", SHARING],
    ],
  ),
  proof(
    4,
    "same-angles",
    "In triangle [ABC], angles [a] and [b] are equal.",
    "[AB] = [AC]",
    [
      step("draw", "Draw [AD] so that [c] = [d]", "You can cut any angle in half"),
      step("told", "[a] = [b]", TOLD),
      {
        id: "third",
        says: "[e] = [f]",
        because: "Each triangle's angles add to 180°, and the other two angles are equal",
        uses: ["triangle"],
        needs: ["draw", "told"],
      },
      step("shared", "Both triangles have side [AD]", SHARED, "draw"),
      by("cong", "Triangles [ABD] and [ACD] are congruent", "asa", "draw", "third", "shared"),
      by("end", "[AB] = [AC]", "parts", "cong"),
    ],
    [
      ["third", "untrue", "Two angles that touch are always equal"],
      ["shared", "unfit", "[AD] is inside triangle [ABC]"],
      ["cong", "untrue", SHARING],
    ],
  ),
  proof(
    4,
    "right-two",
    "Triangle [ABC] has a right angle, [c].",
    "[a] + [b] = 90°",
    [
      step("told", "[c] = 90°", TOLD),
      by("all", "[a] + [b] + [c] = 180°", "triangle"),
      step("put", "[a] + [b] + 90° = 180°", "Put 90° in place of [c]", "told", "all"),
      step("end", "[a] + [b] = 90°", "Take 90° away from both sides", "put"),
    ],
    [
      ["all", "untrue", "Any three angles add to 180°"],
      ["put", "unfit", "[c] is the biggest angle"],
    ],
  ),
  proof(
    4,
    "sixty",
    "All three sides of triangle [ABC] are equal.",
    "[a], [b] and [c] are each 60°",
    [
      {
        id: "one",
        says: "[b] = [c]",
        because: "They're across from equal sides, [AC] and [AB]",
        uses: ["same-sides"],
        needs: [],
      },
      {
        id: "two",
        says: "[a] = [c]",
        because: "They're across from equal sides, [BC] and [AB]",
        uses: ["same-sides"],
        needs: [],
      },
      by("all", "[a] + [b] + [c] = 180°", "triangle"),
      step("put", "[c] + [c] + [c] = 180°", "Put [c] in place of [a] and [b]", "one", "two", "all"),
      step("end", "[a], [b] and [c] are each 60°", "Divide 180° by 3. All three are equal", "put"),
    ],
    [
      ["one", "untrue", "Every triangle has two equal angles"],
      ["all", "untrue", "Any three angles add to 180°"],
      ["put", "unfit", "A triangle has three angles"],
    ],
  ),
];

const HALVED = "A diagonal always cuts a corner into two equal angles";
const JOIN = "You can draw a line between any two points";

const FOUR_SIDES: readonly GeoProof[] = [
  proof(
    5,
    "sides",
    "[ABCD] is a parallelogram, so its opposite sides are parallel.",
    "[AB] = [CD] and [BC] = [DA]",
    [
      step("draw", "Draw [AC]", JOIN),
      by("one", "[a] = [c]", "alternate", "draw"),
      by("two", "[b] = [d]", "alternate", "draw"),
      step("shared", "Both triangles have side [AC]", SHARED, "draw"),
      by("cong", "Triangles [ABC] and [CDA] are congruent", "asa", "one", "two", "shared"),
      by("end", "[AB] = [CD] and [BC] = [DA]", "parts", "cong"),
    ],
    [
      ["one", "untrue", HALVED, "[a] = [d]"],
      ["shared", "unfit", "[AC] is inside the parallelogram"],
      ["cong", "untrue", SHARING],
    ],
    ["sas"],
    [["one", "untrue", CROSS]],
  ),
  proof(
    5,
    "corners",
    "[ABCD] is a parallelogram, so its opposite sides are parallel.",
    "[a] = [c]",
    [
      by("one", "[a] + [b] = 180°", "same-side"),
      by("two", "[c] + [b] = 180°", "same-side"),
      step("same", "[a] + [b] = [c] + [b]", "Both totals are 180°", "one", "two"),
      step("end", "[a] = [c]", "Take [b] away from both sides", "same"),
    ],
    [
      ["one", "untrue", "Corners next to each other are always equal", "[a] = [b]"],
      ["same", "unfit", "[b] is in both totals"],
    ],
    ["straight", "opposite"],
    [["one", "untrue", "Any two corners of a four-sided shape add to 180°"]],
  ),
  proof(
    5,
    "diagonals",
    "[ABCD] is a parallelogram, so its opposite sides are parallel. Its diagonals cross at [E].",
    "[AE] = [CE] and [BE] = [DE]",
    [
      by("one", "[a] = [c]", "alternate"),
      by("two", "[b] = [d]", "alternate"),
      by("side", "[AB] = [CD]", "sides"),
      by("cong", "Triangles [ABE] and [CDE] are congruent", "asa", "one", "two", "side"),
      by("end", "[AE] = [CE] and [BE] = [DE]", "parts", "cong"),
    ],
    [
      ["side", "untrue", "All four sides of a parallelogram are equal", "[AB] = [BC]"],
      ["side", "unfit", "[AB] and [CD] are parallel"],
      ["cong", "untrue", "Triangles that touch at a corner are always congruent"],
    ],
    ["sss"],
    [["side", "untrue", "All four sides of a parallelogram are equal"]],
  ),
  proof(
    5,
    "test-sides",
    "A four-sided shape [ABCD] has [AB] = [CD] and [BC] = [DA].",
    "[ABCD] is a parallelogram",
    [
      step("told", "[AB] = [CD] and [BC] = [DA]", TOLD),
      step("draw", "Draw [AC]", JOIN),
      step("shared", "Both triangles have side [AC]", SHARED, "draw"),
      by("cong", "Triangles [ABC] and [CDA] are congruent", "sss", "told", "shared"),
      by("parts", "[a] = [c] and [b] = [d]", "parts", "cong"),
      by("end", "Opposite sides are parallel, so [ABCD] is a parallelogram", "alternate-back", "parts"),
    ],
    [
      ["parts", "untrue", HALVED, "[a] = [d] and [b] = [c]"],
      ["parts", "circular", factSays("alternate")],
      ["cong", "unfit", "The triangles share side [AC]"],
    ],
    ["alternate"],
    [["parts", "untrue", CROSS]],
  ),
  proof(
    5,
    "test-pair",
    "In the four-sided shape [ABCD], sides [AB] and [CD] are equal and parallel.",
    "[ABCD] is a parallelogram",
    [
      step("told", "[AB] = [CD]", TOLD),
      step("draw", "Draw [AC]", JOIN),
      by("one", "[a] = [c]", "alternate", "draw"),
      step("shared", "Both triangles have side [AC]", SHARED, "draw"),
      by("cong", "Triangles [ABC] and [CDA] are congruent", "sas", "told", "one", "shared"),
      by("parts", "[b] = [d]", "parts", "cong"),
      by("end", "[BC] and [DA] are parallel too, so [ABCD] is a parallelogram", "alternate-back", "parts"),
    ],
    [
      ["one", "untrue", HALVED, "[a] = [d]"],
      ["parts", "circular", factSays("alternate")],
      ["cong", "unfit", "The triangles share side [AC]"],
    ],
    ["asa"],
    [["one", "untrue", CROSS]],
  ),
  proof(
    5,
    "rectangle",
    "[ABCD] is a rectangle: a parallelogram with four 90° angles.",
    "[AC] = [BD]",
    [
      step("right", "[a] = [b]", "Both are 90°"),
      by("side", "[BC] = [AD]", "sides"),
      step("shared", "Both triangles have side [AB]", SHARED),
      by("cong", "Triangles [ABC] and [BAD] are congruent", "sas", "right", "side", "shared"),
      by("end", "[AC] = [BD]", "parts", "cong"),
    ],
    [
      ["side", "untrue", "All four sides of a rectangle are equal", "[AB] = [BC]"],
      ["side", "unfit", "[BC] and [AD] are parallel"],
      ["cong", "untrue", SHARING],
    ],
    ["sss"],
    [["side", "untrue", "All four sides of a rectangle are equal"]],
  ),
  proof(
    5,
    "rhombus",
    "[ABCD] is a parallelogram with four equal sides. Its diagonals cross at [E].",
    "[a] = 90° and [b] = 90°",
    [
      step("told", "[AB] = [AD]", "All four sides are equal"),
      by("half", "[BE] = [DE]", "diagonals"),
      step("shared", "Both triangles have side [AE]", SHARED),
      by("cong", "Triangles [ABE] and [ADE] are congruent", "sss", "told", "half", "shared"),
      by("same", "[a] = [b]", "parts", "cong"),
      by("line", "[a] + [b] = 180°", "straight"),
      step("end", "[a] = 90° and [b] = 90°", "They're equal, and they add to 180°", "same", "line"),
    ],
    [
      ["half", "untrue", "A parallelogram's diagonals are always equal", "[AE] = [BE]"],
      ["same", "unfit", "Both angles are at [E]"],
      ["cong", "untrue", SHARING],
    ],
    ["sas"],
    [["half", "untrue", "Two lines that cross always cut each other in half"]],
  ),
];

export const GEO_PROOFS: readonly GeoProof[] = [...LINES, ...TRIANGLES, ...FOUR_SIDES];
export const geoProofOf = (id: string): GeoProof | undefined => GEO_PROOFS.find((p) => p.id === id);

/** The letters a figure can have: its points, and its angles. The two never use the same letter. */
export const LETTERS: Record<string, string> = { ABCDE: "pqrstu", PQRST: "abcdef", JKLMN: "uvwxyz" };
export const NAMES = Object.keys(LETTERS);

/** One letter of a proof, in this problem's letters. */
export function rename(letter: string, names: string): string {
  const [from, to] = /[A-Z]/.test(letter) ? ["ABCDE", names] : ["abcdef", LETTERS[names]];
  return to[from.indexOf(letter)] ?? letter;
}
/** Words with the letters in brackets changed to this problem's. */
export const inLetters = (text: string, names: string): string =>
  text.replace(/\[([A-Za-z]+)\]/g, (_, letters: string) => [...letters].map((l) => rename(l, names)).join(""));
/** What some words are about: "a", "AB" or "ABC", in the proof's own letters. */
export const partsIn = (text: string): string[] => [...text.matchAll(/\[([A-Za-z]+)\]/g)].map((m) => m[1]);

/** The flaws that can be the card that doesn't belong. At level 5 cards don't show reasons, so what it says must be false. */
export const extraCards = ({ level, flaws }: GeoProof): GeoFlaw[] =>
  level === 3 ? [] : flaws.filter((f) => (level === 5 ? f.bare : f.kind !== "unfit"));
/** At level 5 students choose these cards' reasons. A card that doesn't belong asks too, or it would stand out. */
export const asksWhy = ({ level, steps }: GeoProof, card: string): boolean =>
  level === 5 && (steps.find((s) => s.id === card)?.uses !== undefined || card.startsWith("x"));
/** The reasons to choose from at level 5: those it uses, the goal itself, and some that fit no step. */
export const reasonsFor5 = ({ steps, lures, proves }: GeoProof): FactId[] => [
  ...new Set([...steps.flatMap((s) => s.uses ?? []), proves, ...lures]),
];

/**
 * The flaws a classmate's proof can have. A bare one says something else than the step it replaces, so a later step
 * would be missing what it needs, and two steps would be wrong. It has a twin, with only the reason changed.
 */
export const forReview = ({ flaws }: GeoProof): GeoFlaw[] => flaws.filter((f) => !f.bare);
/** The twin of a bare flaw. Links made before 2026-12-30 can have either. */
export const twinOf = ({ flaws }: GeoProof, id: string): string => {
  const flaw = flaws.find((f) => f.id === id);
  if (!flaw?.bare) return id;
  return flaws.findLast((f) => !f.bare && f.insteadOf === flaw.insteadOf && f.kind === flaw.kind)!.id;
};
