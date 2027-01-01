import { definePracticeExamples } from "../../core/practice";
import { lineSays } from "./argue";
import { claimOf, type Verdict } from "./claims";
import { dotProofOf } from "./dotProofs";
import type { FlawKind } from "./flaws";
import { findGeoFlaw, geoMisfit, missingStep, solveProof, wrongProofs } from "./geoExamples";
import practice, {
  type ArgueProblem,
  type CritiqueProblem,
  type JudgeProblem,
  type OrderProblem,
  type ReviewProblem,
  type ProofResponse,
} from "./practice";

/*
 * practice.ts tests a few numbers with each claim's rule, and follows each step's needs. This says outright which
 * numbers work, tries hundreds of them, writes out every logical order by hand, and finds flaws by reading the words.
 */

const whole = Array.from({ length: 200 }, (_, i) => i);
const tenths = Array.from({ length: 801 }, (_, i) => (i - 400) / 10);
const times = (k: number) => whole.map((n) => n * k);
const odds = whole.map((n) => 2 * n + 1);
const primes = whole.filter((n) => n > 1 && !whole.some((d) => d > 1 && d < n && n % d === 0));

/** For each claim, the numbers it's about, and which of them work. */
export const WORKS: Record<string, [about: readonly number[], works: (n: number) => boolean]> = {
  "double-bigger": [tenths, (n) => n > 0],
  "square-bigger": [tenths, (n) => n < 0 || n > 1],
  "half-smaller": [tenths, (n) => n > 0],
  "opposite-negative": [tenths, (n) => n > 0],
  "take-five": [tenths, (n) => n < 5],
  "three-odd": [times(3), (n) => /[13579]$/.test(String(n))],
  "prime-odd": [primes, (n) => n !== 2],
  "half-even": [times(2), (n) => Number.isInteger(n / 4)],
  "square-is-double": [tenths, (n) => n === 0 || n === 2],
  "divide-smaller": [tenths.filter((n) => n > 0), (n) => n > 1],
  "one-more": [tenths, () => true],
  "neighbors-odd": [whole, () => true],
  "neighbors-times": [whole, () => true],
  "six-even": [times(6), () => true],
  "five-then-three": [tenths, () => true],
  "opposites-cancel": [tenths, () => true],
  "odd-and-one": [odds, () => true],
  "add-then-double": [tenths, () => true],
  "three-or-five": [tenths, () => false],
  "square-negative": [tenths, () => false],
  "double-odd": [whole, () => false],
  "tens-end-five": [times(10), () => false],
  "half-odd-whole": [odds, () => false],
  "one-past-three": [times(3), () => false],
  "times-zero": [tenths, () => false],
  "distance-negative": [tenths, () => false],
};

export const verdictOf = (id: string): Verdict => {
  const [about, works] = WORKS[id];
  const some = about.some(works);
  return some && about.some((n) => !works(n)) ? "sometimes" : some ? "always" : "never";
};

/** Every logical order of each dot proof, by hand. */
export const ORDERS: Record<string, string[]> = {
  "odd-odd": ["first second push join end", "second first push join end"],
  "odd-even": ["odd even push alone end", "even odd push alone end"],
  "times-even": ["row copy none end"],
  "odd-times-odd": ["row copy column pair end"],
  "three-in-a-row": ["show move match end"],
  "odd-squares": [
    "one bend two-more next end",
    "bend one two-more next end",
    "bend two-more one next end",
    "bend two-more next one end",
  ],
  stairs: ["build copy fit length end"],
};

/** What's wrong with a step, from its words alone. */
function flawInWords(says: string): FlawKind | null {
  if (
    /stays the same|even number of pairs|splits into 4s|Each pair has|fewer in all|twice as many as|both sets have the same/.test(
      says,
    )
  )
    return "untrue";
  if (/because .*\balways\b/.test(says)) return "circular";
  if (/(\d = \d|\d (rows|stairs)|With \d|becomes)/.test(says) && /always|ever/.test(says)) return "examples";
  if (/because (1 is the smallest|all the rows are the same length)/.test(says)) return "unfit";
  return null;
}

/** The bad line and why, without practice.ts. */
export function findFlaw(p: ArgueProblem | CritiqueProblem | ReviewProblem): { step: number; reason: FlawKind }[] {
  if (p.kind === "review") return findGeoFlaw(p);
  if (p.kind === "critique") {
    const { steps, flaws } = dotProofOf(p.proof)!;
    if (p.lines.length < steps.length)
      return missingStep(
        ORDERS[p.proof].map((o) => o.split(" ")),
        p.lines,
      );
    return p.lines.flatMap((id, step) => {
      const reason = flawInWords([...steps, ...flaws].find((s) => s.id === id)!.says);
      return reason ? [{ step, reason }] : [];
    });
  }
  const claim = claimOf(p.claim)!;
  const [, works] = WORKS[p.claim];
  const found: { step: number; reason: FlawKind }[] = [];
  let reasoned = false;
  let [agree, disagree] = [0, 0];
  p.lines.forEach((l, step) => {
    const says = lineSays(claim, l);
    if ("tried" in l) {
      if (works(l.tried) !== l.ok) found.push({ step, reason: "miscalculated" });
      if (l.ok) agree++;
      else disagree++;
    } else if ("reason" in l) {
      found.push({ step, reason: /because the claim/.test(says) ? "circular" : "unfit" });
      reasoned = true;
    } else if (!reasoned && !(agree > 0 && disagree > 0))
      found.push({ step, reason: /never/.test(says) && disagree === 1 ? "one-counter" : "examples" });
  });
  return found;
}

const orderFor = ({ cards }: OrderProblem, order: string) => ({
  order: order.split(" ").map((id) => cards.indexOf(id)),
});

function judged(p: JudgeProblem) {
  const [, works] = WORKS[p.claim];
  return { yes: p.numbers.filter(works), no: p.numbers.filter((n) => !works(n)), verdict: verdictOf(p.claim) };
}

export default definePracticeExamples(practice, {
  solve(p): ProofResponse {
    if (p.kind === "order") return orderFor(p, ORDERS[p.proof].at(-1)!);
    if (p.kind === "prove") return solveProof(p);
    if (p.kind !== "judge") return { spotted: findFlaw(p)[0] };
    const { yes, no, verdict } = judged(p);
    return verdict === "sometimes" ? { verdict, works: yes[0], fails: no[0] } : { verdict, backing: "proof" };
  },

  wrong(p): { response: ProofResponse; mistake: string | null }[] {
    if (p.kind === "judge") {
      const { yes, no, verdict } = judged(p);
      const [a, b] = p.numbers;
      if (verdict === "sometimes")
        return [
          { response: { verdict: "always", backing: "proof" }, mistake: "used-examples" },
          { response: { verdict: "always", backing: "examples" }, mistake: "used-examples" },
          { response: { verdict: "never", backing: "examples" }, mistake: "said-never-after-one" },
          { response: { verdict, works: no[0], fails: yes[0] }, mistake: "number-doesnt-show-it" },
          { response: { verdict, works: yes[0], fails: yes[1] }, mistake: "number-doesnt-show-it" },
          { response: { verdict, works: no[0], fails: no.at(-1)! }, mistake: "number-doesnt-show-it" },
          { response: { verdict, works: 999, fails: no[0] }, mistake: null },
        ];
      return [
        { response: { verdict, backing: "examples" }, mistake: "used-examples" },
        { response: { verdict, backing: "claim" }, mistake: "used-the-claim" },
        { response: { verdict, backing: "unfit" }, mistake: "reason-doesnt-fit" },
        { response: { verdict: "sometimes", works: a, fails: b }, mistake: "number-doesnt-show-it" },
        { response: { verdict: verdict === "always" ? "never" : "always", backing: "proof" }, mistake: null },
        { response: { order: [0, 1] }, mistake: null },
      ];
    }
    if (p.kind === "order") {
      const right = ORDERS[p.proof][0].split(" ");
      const [last, ...others] = [...right].reverse();
      const swapped = [...right.slice(0, -2), last, others[0]];
      const say = (ids: string[]) => orderFor(p, ids.join(" "));
      return [
        { response: say([...right].reverse()), mistake: "step-too-early" },
        { response: say(swapped), mistake: "step-too-early" },
        { response: say(right.slice(0, -1)), mistake: null },
        { response: say([...right.slice(0, -1), right[0]]), mistake: null },
        { response: { order: [11, 10, 9, 8].slice(0, right.length) }, mistake: null },
      ];
    }
    if (p.kind === "prove") return wrongProofs(p);
    const { step, reason } = findFlaw(p)[0];
    return [
      ...p.lines.flatMap((_, i) =>
        i === step ? [] : [{ response: { spotted: { step: i, reason } }, mistake: "picked-a-correct-step" }],
      ),
      ...p.reasons
        .filter((r) => r !== reason)
        .map((r) => ({ response: { spotted: { step, reason: r } }, mistake: "misnamed-the-mistake" })),
      { response: { spotted: { step: 40, reason } }, mistake: null },
    ];
  },

  misfit(p, level) {
    if (p.kind === "prove") return geoMisfit(p, level);
    if (p.kind === "review") {
      const misfit = geoMisfit(p, level);
      if (misfit) return misfit;
    } else if (level !== (p.kind === "judge" || p.kind === "argue" ? 1 : 2)) return "the wrong level";
    if (p.kind === "judge") {
      const { yes, no, verdict } = judged(p);
      if (p.numbers.length !== 8 || new Set(p.numbers).size !== 8) return "not eight different numbers";
      if (!p.numbers.every((n) => WORKS[p.claim][0].includes(n) || n === 0.25)) return "a number the claim isn't about";
      // One is enough only when there's no other in the world, such as 2 among the primes.
      if (verdict === "sometimes" && (yes.length < 2 || no.length < (p.claim === "prime-odd" ? 1 : 2)))
        return "not enough numbers to choose from";
      if (verdict === "always" && no.length) return "a number that shouldn't fail";
      if (verdict === "never" && yes.length) return "a number that shouldn't work";
      return p.backings.length === 4 ? null : "the wrong number of reasons";
    }
    if (p.kind === "order") return ORDERS[p.proof].includes(p.cards.join(" ")) ? "already in order" : null;
    const flaws = findFlaw(p);
    if (flaws.length !== 1) return `${flaws.length} bad steps`;
    if (p.reasons.length !== 3 || !p.reasons.includes(flaws[0].reason)) return "the true reason isn't offered";
    return null;
  },
});
