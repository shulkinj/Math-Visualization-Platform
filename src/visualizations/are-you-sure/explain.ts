import { claimOf, show } from "./claims";
import { isTry, truthOf } from "./argue";
import { dotProofOf } from "./dotProofs";
import { factSays } from "./facts";
import type { FlawKind } from "./flaws";
import { geoProofOf, inLetters, type GeoFlaw, type GeoProof } from "./geoProofs";
import { flawIn, type ArgueProblem, type CritiqueProblem, type ReviewProblem } from "./practice";

/* Why each mistake is a mistake, and what would fix it. Shown once a student has found it. */

/** Why each false reason is false. Letters go in brackets, as in geoProofs.ts. */
const FALSE: Record<string, string> = {
  "Any two angles that touch add to 180°":
    "Two angles that touch don't always add to 180°. They do when they make a straight line together.",
  "A line makes equal angles with every line it crosses":
    "A line can cross two lines at different angles. The angles match when those two lines are parallel.",
  "Triangles that share a side are always congruent":
    "Two triangles can share a side and still have different shapes. One matching side isn't enough.",
  "Angles that touch at a point are always equal":
    "Two angles at the same point can be different sizes. These two match because they're opposite angles.",
  "Two angles that touch are always equal": "Two angles can touch and be different sizes.",
  "Any four angles that touch add to 180°":
    "Four angles that touch don't always add to 180°. These do, because they make a straight line together.",
  "Any three angles that touch add to 180°":
    "Three angles that touch don't always add to 180°. These do, because they make a straight line together.",
  "Any three angles add to 180°":
    "Three angles can have any total. These add to 180° because they're the three angles of one triangle.",
  "All triangles have the same three angles":
    "Triangles can have different angles. Only the total is the same for every triangle.",
  "Every triangle has two equal angles":
    "Many triangles have three different angles. These two match because they're across from equal sides.",
  "Triangles that touch at a corner are always congruent":
    "Two triangles can touch at a corner and have different shapes.",
  "All four sides of a parallelogram are equal":
    "Many parallelograms have two long sides and two short ones. Only opposite sides are always equal.",
  "All four sides of a rectangle are equal":
    "Many rectangles have two long sides and two short ones. Only opposite sides are always equal.",
  "Any two corners of a four-sided shape add to 180°":
    "Two corners of a four-sided shape can have other totals. These add to 180° because the sides are parallel.",
  "Two lines that cross always cut each other in half":
    "Two lines can cross anywhere along them. These cut each other in half because they're a parallelogram's diagonals.",
  "A diagonal always cuts a corner into two equal angles":
    "A diagonal can cut a corner into two different angles. That happens in most parallelograms.",
  "Corners next to each other are always equal":
    "In a parallelogram, corners next to each other add to 180°. They're equal only if both are 90°.",
  "A parallelogram's diagonals are always equal":
    "A parallelogram's diagonals can have different lengths. What they do is cut each other in half.",
};

/** Why each true reason isn't enough. */
const NOT_ENOUGH: readonly [RegExp, string][] = [
  [
    /^\[(\w)\] is in both totals$/,
    "It's true that [$1] is in both, but two totals can share an angle and be different.",
  ],
  [/are both less than 180°$/, "They are both less than 180°, but two angles like that can be different sizes."],
  [/^The same line crosses both lines$/, "It does, but a line can cross two lines at different angles."],
  [/^There are four angles in all$/, "There are, but that doesn't say which ones are equal."],
  [/^\[a\] and \[b\] touch$/, "They do, but two angles can touch and be different sizes."],
  [
    /^All three angles are at \[A\]$/,
    "They are, but three angles at one point can have other totals. What matters is that they make a straight line.",
  ],
  [/^There are three angles on each side$/, "There are, but two totals of three angles can be different."],
  [/is inside/, "It is, but a line can be inside a shape without being a side of both triangles."],
  [/is the biggest angle$/, "It is, but that doesn't say how big it is."],
  [/^A triangle has three angles$/, "It does, but that doesn't say which ones are equal."],
  [/^\[\w+\] and \[\w+\] are parallel$/, "They are, but parallel sides can have different lengths."],
  [/^The triangles share side/, "They do, but one matching side isn't enough to make two triangles congruent."],
  [/^Both angles are at/, "They are, but two angles at one point can be different sizes."],
];

/** Why a flaw in a geometry proof is wrong, in the proof's own letters. */
export function whyGeoFlaw(proof: GeoProof, { kind, because }: GeoFlaw): string {
  if (kind === "examples") return "Three drawings can't show it for every drawing. The next one could be different.";
  if (kind === "circular")
    return because === factSays(proof.proves)
      ? "The reason is the claim itself. Someone who doubts the claim would doubt this step too."
      : "That works only if the lines are parallel, and that's the very thing this proof is trying to show.";
  if (kind === "untrue") return FALSE[because] ?? "";
  const found = NOT_ENOUGH.find(([says]) => says.test(because));
  return found ? found[1].replace("$1", found[0].exec(because)![1] ?? "") : "";
}

/** The same for dot proofs, for mistakes that need words of their own. */
const DOT: Record<string, string> = {
  "odd-odd x-smallest":
    "1 is the smallest odd number, but that doesn't say why 5 or 7 has a dot left over. They do because they're odd.",
  "odd-odd x-cancel": "Taking dots away makes the total smaller. It can't stay the same.",
  "odd-even x-pairs":
    "6 is even, but it makes 3 pairs, and 3 is odd. No dots are left over because of what even means.",
  "times-even x-fours": "6 is even, but it doesn't split into 4s. Every even number does split into 2s.",
  "times-even x-same": "They are the same length, but so are rows of 5, and each row of 5 has a dot left over.",
  "odd-times-odd x-each-pair": "A pair never has a leftover dot. Each row has one.",
  "three-in-a-row x-fewer": "The dot only moves to another column. There are as many dots as before.",
  "odd-squares x-double": "The first L has 3 dots, and twice 3 is 6. The next L has 5, which is 2 more than 3.",
  "stairs x-same": "In the first row, one set has 1 dot and the other has more.",
};
export function whyDotFlaw(proof: string, flaw: string, kind: FlawKind): string {
  if (kind === "examples")
    return "Two or three examples can't show it for every number. The next one could be different.";
  if (kind === "circular")
    return "The reason is the claim itself. Someone who doubts the claim would doubt this step too.";
  return DOT[`${proof} ${flaw}`] ?? "";
}

export interface Explained {
  why: string;
  /** What would make it right. */
  fix: string;
}

function explainArgue({ claim: id, lines }: ArgueProblem, step: number, kind: FlawKind): Explained {
  const claim = claimOf(id)!;
  const line = lines[step];
  const truth = truthOf(claim);
  const reason = `A reason that works: ${claim.because}`;
  if (isTry(line))
    return {
      why: `Check it again. ${claim.tells(line.tried, claim.holds(line.tried))}`,
      fix: `So what they found is wrong. The claim is ${truth} true.`,
    };
  const works = claim.pool.filter(claim.holds);
  const fails = claim.pool.filter((n) => !claim.holds(n));
  if (kind === "one-counter")
    return {
      why: "One number that doesn't work shows the claim isn't always true. It can still work for other numbers.",
      fix: `${show(works.at(-1)!)} works. So the claim is sometimes true.`,
    };
  if (kind === "circular")
    return {
      why: "The reason is the claim itself. Someone who doubts the claim would doubt this step too.",
      fix: reason,
    };
  if (kind === "unfit")
    return { why: `This is true: “${claim.unfit}” But it doesn't say why the claim is ${truth} true.`, fix: reason };
  const tried = lines.filter(isTry).length;
  const why = `Trying ${tried} numbers can't show it for every number. One they didn't try could be different.`;
  if (truth !== "sometimes")
    return { why: `${why} The claim is ${truth} true, but this doesn't prove it.`, fix: reason };
  const so = "so" in line && line.so === "never" ? works : fails;
  return { why, fix: `Try ${show(so[0])}. ${claim.tells(so[0], claim.holds(so[0]))}` };
}

/** Why the bad step is bad, and what would fix it. */
export function explain(problem: ArgueProblem | CritiqueProblem | ReviewProblem): Explained {
  const { step, reason: kind } = flawIn(problem);
  if (problem.kind === "argue") return explainArgue(problem, step, kind);
  const geo = problem.kind === "review" ? geoProofOf(problem.proof)! : null;
  const { steps, flaws } = geo ?? dotProofOf(problem.proof)!;
  const say = (text: string) => (problem.kind === "review" ? inLetters(text, problem.names) : text);
  if (kind === "skipped") {
    const gap = steps.find((s) => !problem.lines.includes(s.id))!;
    return {
      why: `It uses something that no step has shown: “${say(gap.says)}”`,
      fix: "Put that step in before this one, and the proof works.",
    };
  }
  const flaw = flaws.find((f) => f.id === problem.lines[step])!;
  if (!geo) {
    const right = steps.find((s) => s.id === flaw.insteadOf)!;
    return { why: whyDotFlaw(problem.proof, flaw.id, kind), fix: `A step that works: “${right.says}”` };
  }
  const right = geo.steps.find((s) => s.id === flaw.insteadOf)!;
  return { why: say(whyGeoFlaw(geo, flaw as GeoFlaw)), fix: `A reason that works: “${say(right.because)}.”` };
}
