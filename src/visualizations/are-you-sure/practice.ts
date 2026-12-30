import { pick, shuffle, streamFor } from "../../core/math/random";
import { definePractice, drawDistinct, evenMix, type Checked, type SkillId } from "../../core/practice";
import { firstLoose, isWhole, someOrder, wrongPlaces, type Proof } from "../../core/proofs";
import {
  checkSpotted,
  parseSpotted,
  SPOT_MISTAKES,
  threeReasons,
  wholeNumbers,
  type Spotted,
} from "../../core/puzzles";
import { faults, readLines, truthOf, type ArgueLine } from "./argue";
import { claimOf, CLAIMS, show, VERDICTS, verdictFrom, type Claim } from "./claims";
import { DOT_PROOFS, dotProofOf } from "./dotProofs";
import { factSays, isFact, type FactId } from "./facts";
import { ARGUABLE, CLAIM_FLAWS, DOT_FLAWS, FLAW_NAMES, GEO_FLAW_KINDS, type FlawKind } from "./flaws";
import { SHAPES, TURNS, type Pose } from "./drawings";
import { asksWhy, extraCards, forReview, GEO_PROOFS, geoProofOf, inLetters, NAMES, twinOf } from "./geoProofs";

export type Mode = "build" | "spot";

/** Ways to back up "always" or "never". Only "proof" does. */
export const BACKINGS = ["proof", "examples", "claim", "unfit"] as const;
export type Backing = (typeof BACKINGS)[number];

/** Decide whether a claim is always, sometimes or never true, and back it up. */
export interface JudgeProblem {
  kind: "judge";
  claim: string;
  /** Numbers to choose from, smallest first. */
  numbers: number[];
  /** The reasons, in the order they're shown. */
  backings: Backing[];
}
/** Put a proof's steps in order. */
export interface OrderProblem {
  kind: "order";
  proof: string;
  /** The numbers its pictures show. */
  numbers: number[];
  /** Its steps, in the order they're shown. */
  cards: string[];
}
/** Find the bad line in a classmate's argument about a claim. */
export interface ArgueProblem {
  kind: "argue";
  claim: string;
  lines: ArgueLine[];
  reasons: FlawKind[];
}
/** Find the bad step in a classmate's proof. */
export interface CritiqueProblem {
  kind: "critique";
  proof: string;
  numbers: number[];
  lines: string[];
  reasons: FlawKind[];
}
/** A geometry proof, and how its figure is lettered, shaped and turned. */
interface Figured extends Pose {
  proof: string;
  /** The letters of its points: one of `NAMES`. */
  names: string;
}
/** Put a geometry proof's steps in order. From level 4 one card doesn't belong, and at level 5 students give reasons. */
export interface ProveProblem extends Figured {
  kind: "prove";
  cards: string[];
}
/** Find the bad step in a classmate's geometry proof. */
export interface ReviewProblem extends Figured {
  kind: "review";
  lines: string[];
  reasons: FlawKind[];
}
export type ProofProblem = JudgeProblem | OrderProblem | ArgueProblem | CritiqueProblem | ProveProblem | ReviewProblem;

/** One of these for each kind of problem, so nothing unfilled is ever sent. */
export type ProofResponse =
  | { verdict: "sometimes"; works: number; fails: number }
  | { verdict: "always" | "never"; backing: Backing }
  /** The cards' places in `cards`, in the order the student put them. */
  | { order: number[] }
  /** At level 5, with the reason for each step, or null for a step that shows its own. */
  | { order: number[]; because: (FactId | null)[] }
  | { spotted: Spotted<FlawKind> };

const TRAY = 8;
const MOST_CARDS = 12;

/** The wrong line and why, worked out from the lines. */
export function flawIn(problem: ArgueProblem | CritiqueProblem | ReviewProblem): Spotted<FlawKind> {
  if (problem.kind === "argue") {
    const all = faults(claimOf(problem.claim)!, problem.lines);
    const step = all.findIndex((f) => f !== null);
    return { step, reason: all[step]! };
  }
  const proof = problem.kind === "review" ? geoProofOf(problem.proof)! : dotProofOf(problem.proof)!;
  const [step] = wrongPlaces(proof, problem.lines);
  // A step that's fine by itself, but needs one that was left out.
  return { step, reason: proof.flaws.find((f) => f.id === problem.lines[step])?.kind ?? "skipped" };
}

/** Numbers to try, smallest first, with at least two that work and two that don't if the claim allows. */
function trayFor(rand: () => number, claim: Claim): number[] {
  const mixed = shuffle(rand, claim.pool);
  const [yes, no] = [mixed.filter(claim.holds), mixed.filter((n) => !claim.holds(n))];
  const must = [...yes.slice(0, 2), ...no.slice(0, 2)];
  const rest = mixed.filter((n) => !must.includes(n));
  return [...must, ...rest].slice(0, TRAY).sort((a, b) => a - b);
}

/** A classmate's argument with one bad line of this kind, or null if this claim can't have one. */
function argueWith(rand: () => number, claim: Claim, flaw: FlawKind): ArgueLine[] | null {
  const mixed = shuffle(rand, claim.pool);
  const [yes, no] = [mixed.filter(claim.holds), mixed.filter((n) => !claim.holds(n))];
  const tries = (from: number[], count: number, ok: boolean) => from.slice(0, count).map((tried) => ({ tried, ok }));
  const truth = truthOf(claim);
  /** What the numbers that agree would lead someone to say. */
  const so = truth === "never" ? "never" : "always";
  const agree = (count: number) => (so === "always" ? tries(yes, count, true) : tries(no, count, false));
  switch (flaw) {
    case "examples":
      return yes.length + no.length < 3 || agree(2).length < 2 ? null : [...agree(2 + Math.floor(rand() * 2)), { so }];
    case "one-counter":
      return truth === "sometimes" ? [...tries(no, 1, false), { so: "never" }] : null;
    case "circular":
    case "unfit":
      if (truth === "sometimes") return null;
      return [...agree(1 + Math.floor(rand() * 2)), { reason: flaw === "circular" ? "claim" : "unfit", so }, { so }];
    case "miscalculated": {
      // One number that really agrees, and one that's misjudged, so that "sometimes" follows from what they found.
      const good = truth === "sometimes" ? rand() < 0.5 : truth === "always";
      const from = good ? yes : no;
      if (from.length < 2) return null;
      return [
        ...shuffle(rand, [
          { tried: from[0], ok: good },
          { tried: from[1], ok: !good },
        ]),
        { so: "sometimes" },
      ];
    }
    default:
      return null;
  }
}

const reasonsFor = (rand: () => number, truth: FlawKind, all: readonly FlawKind[]) =>
  threeReasons(rand, truth, all, ARGUABLE[truth]);

function makeJudge(rand: () => number, count: number): ProofProblem[] {
  const verdicts = evenMix(rand, VERDICTS, count);
  const waiting = shuffle(rand, CLAIMS);
  return drawDistinct(count, (i) => {
    // Each claim comes once, until this verdict's have run out.
    const at = waiting.findIndex((c) => truthOf(c) === verdicts[i]);
    const claim =
      at < 0
        ? pick(
            rand,
            CLAIMS.filter((c) => truthOf(c) === verdicts[i]),
          )
        : waiting.splice(at, 1)[0];
    return { kind: "judge", claim: claim.id, numbers: trayFor(rand, claim), backings: shuffle(rand, BACKINGS) };
  });
}

function makeArgue(rand: () => number, count: number): ProofProblem[] {
  // Getting the math wrong comes twice, because it's the only one that can come first.
  const flaws = evenMix(rand, [...CLAIM_FLAWS, "miscalculated" as const], count);
  const used = new Set<string>();
  return drawDistinct(count, (i) => {
    const fresh = CLAIMS.filter((c) => !used.has(c.id));
    const claim = pick(rand, fresh.length ? fresh : CLAIMS);
    const lines = argueWith(rand, claim, flaws[i]);
    const reasons = lines && reasonsFor(rand, flaws[i], CLAIM_FLAWS);
    if (!lines || !reasons) {
      if (!fresh.length) used.clear();
      return null;
    }
    used.add(claim.id);
    return { kind: "argue", claim: claim.id, lines, reasons };
  });
}

function makeOrder(rand: () => number, count: number): ProofProblem[] {
  const proofs = evenMix(rand, DOT_PROOFS, count);
  return drawDistinct(count, (i) => {
    const { id, steps, sizes } = proofs[i];
    const cards = shuffle(
      rand,
      steps.map((s) => s.id),
    );
    // Never start with the work already done, or nearly.
    if ((firstLoose(steps, cards) ?? cards.length) > 1) return null;
    return { kind: "order", proof: id, numbers: [...pick(rand, sizes)], cards };
  });
}

/** How often a classmate's proof leaves a step out, instead of having a bad one. */
const GAPS = 0.25;

/** A classmate's proof with one thing wrong, and what kind of thing. */
function goWrong(
  rand: () => number,
  steps: Proof["steps"],
  flaws: Proof<FlawKind>["flaws"],
  gaps: readonly string[],
): { lines: string[]; kind: FlawKind } {
  const order = someOrder(rand, steps);
  if (gaps.length && rand() < GAPS) {
    const gap = pick(rand, gaps);
    return { lines: order.filter((s) => s !== gap), kind: "skipped" };
  }
  // A place first, and then a flaw there, so the few that come early or last aren't lost among the rest.
  const place = pick(rand, [...new Set(flaws.map((f) => f.insteadOf))]);
  const flaw = pick(
    rand,
    flaws.filter((f) => f.insteadOf === place),
  );
  return { lines: order.map((s) => (s === place ? flaw.id : s)), kind: flaw.kind };
}

function makeCritique(rand: () => number, count: number): ProofProblem[] {
  const proofs = evenMix(rand, DOT_PROOFS, count);
  return drawDistinct(count, (i) => {
    const { id, steps, sizes, flaws, gaps } = proofs[i];
    const { lines, kind } = goWrong(rand, steps, flaws, gaps);
    const reasons = reasonsFor(rand, kind, DOT_FLAWS);
    return reasons && { kind: "critique", proof: id, numbers: [...pick(rand, sizes)], lines, reasons };
  });
}

const poseFor = (rand: () => number): Omit<Figured, "proof"> => ({
  names: pick(rand, NAMES),
  shape: pick(rand, SHAPES),
  turn: pick(rand, TURNS),
  flip: rand() < 0.5,
});

const makeProve = (level: number) => (rand: () => number, count: number) => {
  const proofs = evenMix(
    rand,
    GEO_PROOFS.filter((p) => p.level === level),
    count,
  );
  return drawDistinct<ProofProblem>(count, (i) => {
    const proof = proofs[i];
    const extra = extraCards(proof);
    const cards = shuffle(rand, [...proof.steps.map((s) => s.id), ...(extra.length ? [pick(rand, extra).id] : [])]);
    if ((firstLoose(proof.steps, cards) ?? cards.length) > 1) return null;
    return { kind: "prove", proof: proof.id, ...poseFor(rand), cards };
  });
};

const makeReview = (level: number) => (rand: () => number, count: number) => {
  const proofs = evenMix(
    rand,
    GEO_PROOFS.filter((p) => p.level === level),
    count,
  );
  return drawDistinct<ProofProblem>(count, (i) => {
    const { id, steps, gaps } = proofs[i];
    const { lines, kind } = goWrong(rand, steps, forReview(proofs[i]), gaps);
    const reasons = reasonsFor(rand, kind, GEO_FLAW_KINDS);
    return reasons && { kind: "review", proof: id, ...poseFor(rand), lines, reasons };
  });
};

const MAKERS: Record<Mode, Record<number, (rand: () => number, count: number) => ProofProblem[]>> = {
  build: { 1: makeJudge, 2: makeOrder, 3: makeProve(3), 4: makeProve(4), 5: makeProve(5) },
  spot: { 1: makeArgue, 2: makeCritique, 3: makeReview(3), 4: makeReview(4), 5: makeReview(5) },
};

/** Why each backing isn't a proof. */
const BACKING_MISTAKES: Record<Exclude<Backing, "proof">, string> = {
  examples: "used-examples",
  claim: "used-the-claim",
  unfit: "reason-doesnt-fit",
};

function checkJudge(problem: JudgeProblem, response: ProofResponse): Omit<Checked, "skills"> {
  if (!("verdict" in response)) return { correct: false };
  const claim = claimOf(problem.claim)!;
  const truth = verdictFrom(claim, problem.numbers);
  if (response.verdict === "sometimes") {
    const { works, fails } = response;
    const detail = `Sometimes: ${show(works)} works, ${show(fails)} doesn't`;
    // The page can't send any others.
    if (!problem.numbers.includes(works) || !problem.numbers.includes(fails)) return { correct: false };
    if (claim.holds(works) && !claim.holds(fails)) return { correct: true, detail };
    return { correct: false, detail, mistake: "number-doesnt-show-it" };
  }
  const { verdict, backing } = response;
  const detail = `${verdict === "always" ? "Always" : "Never"}, backed up with ${
    { proof: "a reason", examples: "examples", claim: "the claim itself", unfit: "a reason that doesn't fit" }[backing]
  }`;
  if (truth === "sometimes")
    return { correct: false, detail, mistake: verdict === "always" ? "used-examples" : "said-never-after-one" };
  if (verdict !== truth) return { correct: false, detail };
  return backing === "proof"
    ? { correct: true, detail }
    : { correct: false, detail, mistake: BACKING_MISTAKES[backing] };
}

/** The first card that doesn't follow from those before it, or null if the whole proof is right. */
export function looseCard({ proof, cards }: OrderProblem, order: readonly number[]): number | null {
  return firstLoose(
    dotProofOf(proof)!.steps,
    order.map((i) => cards[i] ?? ""),
  );
}

function checkOrder(problem: OrderProblem, response: ProofResponse): Omit<Checked, "skills"> {
  if (!("order" in response)) return { correct: false };
  const { steps } = dotProofOf(problem.proof)!;
  const order = response.order.map((i) => problem.cards[i] ?? "");
  if (order.length !== steps.length || new Set(order).size !== order.length) return { correct: false };
  if (isWhole(steps, order)) return { correct: true, detail: "Every step in a logical order" };
  const at = firstLoose(steps, order)!;
  return {
    correct: false,
    detail: `Step ${at + 1} came too early: “${steps.find((s) => s.id === order[at])?.says ?? "?"}”`,
    mistake: "step-too-early",
  };
}

/** What's wrong with a card that doesn't belong. */
const EXTRA_MISTAKES: Partial<Record<FlawKind, string>> = {
  examples: "measured-examples",
  circular: "used-the-goal",
  untrue: "false-step",
};

export interface Trouble {
  /** The first space that's wrong. */
  at: number;
  what: "early" | "extra" | "reason";
  mistake: string;
}
/** The first thing wrong with a geometry proof, or null if it's all right. */
export function troubleIn(
  problem: ProveProblem,
  order: readonly number[],
  because: readonly (FactId | null)[] = [],
): Trouble | null {
  const proof = geoProofOf(problem.proof)!;
  const ids = order.map((i) => problem.cards[i] ?? "");
  const loose = firstLoose(proof.steps, ids);
  for (const [at, id] of ids.entries()) {
    if (at === loose) {
      const flaw = proof.flaws.find((f) => f.id === id);
      return flaw
        ? { at, what: "extra", mistake: EXTRA_MISTAKES[flaw.kind]! }
        : { at, what: "early", mistake: "step-too-early" };
    }
    const reason = because[at] ?? null;
    if (asksWhy(proof, id) && !proof.steps.find((s) => s.id === id)!.uses!.some((u) => u === reason))
      return { at, what: "reason", mistake: reason === proof.proves ? "used-the-goal" : "wrong-reason" };
  }
  return null;
}

function checkProve(problem: ProveProblem, response: ProofResponse): Omit<Checked, "skills"> {
  if (!("order" in response)) return { correct: false };
  const { order } = response;
  const because = "because" in response ? response.because : undefined;
  const { steps, flaws, level } = geoProofOf(problem.proof)!;
  const whole =
    order.length === steps.length && new Set(order).size === order.length && order.every((i) => i in problem.cards);
  if (!whole || (level === 5) !== (because !== undefined) || (because && because.length !== order.length))
    return { correct: false };
  const trouble = troubleIn(problem, order, because);
  if (!trouble)
    return { correct: true, detail: `Every step in a logical order${level === 5 ? ", with its reason" : ""}` };
  const { at, what, mistake } = trouble;
  const says = inLetters([...steps, ...flaws].find((s) => s.id === problem.cards[order[at]])!.says, problem.names);
  const reason = because?.[at];
  const detail = {
    early: `Step ${at + 1} came too early: “${says}”`,
    extra: `Used the step that doesn't belong: “${says}”`,
    reason: `Step ${at + 1}, “${says}”, because “${reason ? factSays(reason) : "?"}”`,
  }[what];
  return { correct: false, detail, mistake };
}

const GEO_SKILLS: Record<number, SkillId> = { 3: "proof.lines", 4: "proof.triangles", 5: "proof.four-sides" };

const SKILLS: Record<Exclude<ProofProblem["kind"], "prove" | "review">, SkillId[]> = {
  judge: ["proof.judge-claims"],
  argue: ["proof.judge-claims", "proof.find-flaw"],
  order: ["proof.order-steps"],
  critique: ["proof.order-steps", "proof.find-flaw"],
};

const isBacking = (x: unknown): x is Backing => BACKINGS.includes(x as Backing);

function skillsFor(problem: ProofProblem): SkillId[] {
  if (problem.kind !== "prove" && problem.kind !== "review") return SKILLS[problem.kind];
  const about = GEO_SKILLS[geoProofOf(problem.proof)!.level];
  return [about, problem.kind === "prove" ? "proof.order-steps" : "proof.find-flaw"];
}

export default definePractice<ProofProblem, ProofResponse>({
  skills: [
    "proof.judge-claims",
    "proof.order-steps",
    "proof.find-flaw",
    "proof.lines",
    "proof.triangles",
    "proof.four-sides",
  ],
  levels: [
    { id: 1, label: "Always, sometimes, never" },
    { id: 2, label: "Dot proofs" },
    { id: 3, label: "Lines and angles" },
    { id: 4, label: "Triangles" },
    { id: 5, label: "Four sides" },
  ],
  modes: [
    {
      id: "build",
      label: "Build the proof",
      about:
        "Click the steps into order. At level 1, decide if a claim is always, sometimes or never true, and back it up. At levels 4 and 5 one step doesn't belong, and at level 5 students also choose the reasons.",
    },
    {
      id: "spot",
      label: "Spot the mistake",
      about: "Read a classmate's argument with one bad step. Find that step, and say what's wrong with it.",
    },
  ],
  tries: null,
  mistakes: {
    "used-examples": {
      teacher: "Used examples as a proof",
      student: "A few numbers can't show it for every number. What about the ones you didn't try?",
    },
    "used-the-claim": {
      teacher: "Used the thing being proved as a reason",
      student: "That only says the claim again. Why is it true?",
    },
    "reason-doesnt-fit": {
      teacher: "Gave a true reason that doesn't fit",
      student: "That's true, but it isn't the reason. Which one explains your answer?",
    },
    "said-never-after-one": {
      teacher: "Said “never” when it's only sometimes false",
      student: "One number that doesn't work means it isn't always true. Could a different number work?",
    },
    "number-doesnt-show-it": {
      teacher: "Said “sometimes”, with a number that doesn't show it",
      student: "Check both of your numbers. The first should make the claim true, and the second should make it false.",
    },
    "step-too-early": {
      teacher: "Used a step before the steps it needs",
      student: "The marked step uses something you haven't shown yet. What should come before it?",
    },
    "measured-examples": {
      teacher: "Used measuring as a proof",
      student: "Measuring a few drawings can't show it for every drawing. Leave out the marked step, and use another.",
    },
    "used-the-goal": {
      teacher: "Used the goal of a proof as a reason in it",
      student: "The marked step uses the very thing you're proving. What else could you use?",
    },
    "false-step": {
      teacher: "Used a step that isn't always true",
      student: "The marked step uses something that isn't always true. Leave it out, and use another.",
    },
    "wrong-reason": {
      teacher: "Chose a reason that doesn't fit the step",
      student: "The marked step is right, but that isn't the reason. What tells you it's true?",
    },
    ...SPOT_MISTAKES,
    "picked-a-correct-step": {
      ...SPOT_MISTAKES["picked-a-correct-step"],
      student: "That step is fine: it follows from what comes before it. Look for one that doesn't.",
    },
  },

  generate({ seed, level, count, mode: asked }) {
    const mode: Mode = asked === "spot" ? "spot" : "build";
    const make = MAKERS[mode][level] ?? MAKERS[mode][1];
    return make(streamFor(`are-you-sure-${mode}-${level}`, seed), count);
  },

  parseResponse(raw) {
    const { verdict, works, fails, backing, order, because, spotted } = (raw ?? {}) as Record<string, unknown>;
    // Exactly one kind of answer.
    if ([verdict, order, spotted].filter((x) => x !== undefined).length !== 1) return null;
    if (spotted !== undefined) {
      const read = parseSpotted(spotted, FLAW_NAMES);
      return read && { spotted: read };
    }
    if (order !== undefined) {
      const read = wholeNumbers(order, { most: MOST_CARDS, from: 0, to: MOST_CARDS - 1 });
      if (!read || because === undefined) return read && { order: read };
      const fine = Array.isArray(because) && because.length <= MOST_CARDS;
      return fine && because.every((b) => b === null || isFact(b)) ? { order: read, because } : null;
    }
    if (verdict === "sometimes") {
      const fine = (n: unknown): n is number => typeof n === "number" && Math.abs(n) <= 1000;
      return fine(works) && fine(fails) ? { verdict, works, fails } : null;
    }
    return (verdict === "always" || verdict === "never") && isBacking(backing) ? { verdict, backing } : null;
  },

  check(problem, response) {
    const skills = skillsFor(problem);
    if (problem.kind === "judge") return { ...checkJudge(problem, response), skills };
    if (problem.kind === "order") return { ...checkOrder(problem, response), skills };
    if (problem.kind === "prove") return { ...checkProve(problem, response), skills };
    if (!("spotted" in response) || response.spotted.step >= problem.lines.length) return { correct: false, skills };
    return {
      ...checkSpotted(response.spotted, flawIn(problem), FLAW_NAMES),
      skills,
    };
  },

  // Reading takes longest. A dot proof has four or five sentences to read, and as many clicks.
  quick: (problem, correct) => {
    const { kind } = problem;
    if (kind === "prove") return !correct ? 6 : geoProofOf(problem.proof)!.level === 5 ? 20 : 12;
    if (kind === "review") return correct ? 9 : 4;
    if (kind === "judge") return correct ? 6 : 3;
    if (kind === "order") return correct ? 12 : 6;
    return kind === "argue" ? (correct ? 6 : 3) : correct ? 9 : 4;
  },

  describe(problem) {
    if (problem.kind === "judge") return `Always, sometimes or never: ${claimOf(problem.claim)!.says}`;
    if (problem.kind === "argue") return `A classmate on: ${claimOf(problem.claim)!.says}`;
    if (problem.kind === "prove" || problem.kind === "review") {
      const { goal, target } = geoProofOf(problem.proof)!;
      return `${problem.kind === "prove" ? "Prove" : "A classmate's proof"}: ${goal} (${inLetters(target, problem.names)})`;
    }
    const { goal, shows } = dotProofOf(problem.proof)!;
    return `${problem.kind === "order" ? "Prove" : "A classmate's proof"}: ${goal} (shown with ${shows(problem.numbers)})`;
  },
});

const sameList = (a: readonly unknown[], b: readonly unknown[]) =>
  a.length === b.length && a.every((x) => typeof x === "string") && [...a].sort().join() === [...b].sort().join();

/** Three different reasons, with the right one there and nothing else that's arguably true. */
function readReasons(raw: unknown, truth: FlawKind, all: readonly FlawKind[]): FlawKind[] | null {
  if (!Array.isArray(raw) || raw.length !== 3 || new Set(raw).size !== 3) return null;
  const fine = raw.every((r) => r === truth || (all.includes(r) && !ARGUABLE[truth].includes(r)));
  return fine && raw.includes(truth) ? (raw as FlawKind[]) : null;
}

/** A classmate's proof with exactly one bad step, and what's wrong with it. */
function readLinesOf(
  proof: Proof<FlawKind> & { gaps: readonly string[] },
  lines: unknown,
): { lines: string[]; kind: FlawKind } | null {
  if (!Array.isArray(lines)) return null;
  const { steps, gaps } = proof;
  if (lines.length === steps.length - 1) {
    // Every line is a right one, and only one of them needs the step that was left out.
    const gap = gaps.find((g) => !lines.includes(g));
    const own = steps.filter((s) => s.id !== gap).map((s) => s.id);
    return gap && sameList(lines, own) && wrongPlaces(proof, lines).length === 1 ? { lines, kind: "skipped" } : null;
  }
  if (lines.length !== steps.length) return null;
  const known = lines.every((l) => [...proof.steps, ...proof.flaws].some((s) => s.id === l));
  const places = known ? wrongPlaces(proof, lines) : [];
  const flaw = places.length === 1 && proof.flaws.find((f) => f.id === lines[places[0]]);
  return flaw ? { lines, kind: flaw.kind } : null;
}

export const writeProblem = (problem: ProofProblem): string => JSON.stringify(problem);

/** Reads the problem in a share link, which anyone can edit. Null unless it's one this activity could have made. */
export function readProblem(text: string): ProofProblem | null {
  let raw: Record<string, unknown>;
  try {
    raw = (JSON.parse(text) ?? {}) as Record<string, unknown>;
  } catch {
    return null;
  }
  const { kind, numbers } = raw;
  if (kind === "judge" || kind === "argue") {
    const claim = claimOf(String(raw.claim));
    if (!claim) return null;
    if (kind === "judge") {
      const { backings } = raw;
      if (!Array.isArray(numbers) || !Array.isArray(backings) || !sameList(backings, BACKINGS)) return null;
      const fine =
        numbers.length <= TRAY &&
        numbers.every((n, i) => claim.pool.includes(n) && (i === 0 || n > numbers[i - 1])) &&
        // Too few numbers would change the answer.
        numbers.length > 0 &&
        verdictFrom(claim, numbers) === truthOf(claim);
      return fine ? { kind, claim: claim.id, numbers, backings } : null;
    }
    const lines = readLines(raw.lines, claim.id);
    const wrong = lines && faults(claim, lines).filter((f) => f !== null);
    if (!lines || !wrong || wrong.length !== 1) return null;
    const reasons = readReasons(raw.reasons, wrong[0]!, CLAIM_FLAWS);
    return reasons && { kind, claim: claim.id, lines, reasons };
  }
  if (kind === "prove" || kind === "review") {
    const { names, shape, turn, flip } = raw;
    const proof = geoProofOf(String(raw.proof));
    if (!proof || typeof names !== "string" || !NAMES.includes(names) || typeof flip !== "boolean") return null;
    if (!SHAPES.some((s) => s === shape) || !TURNS.some((t) => t === turn)) return null;
    const figure = { proof: proof.id, names, shape: shape as number, turn: turn as number, flip };
    if (kind === "prove") {
      const { cards } = raw;
      if (!Array.isArray(cards)) return null;
      const extra = extraCards(proof);
      const own = proof.steps.map((s) => s.id);
      const fine = extra.length ? extra.some((x) => sameList(cards, [...own, x.id])) : sameList(cards, own);
      return fine ? { kind, ...figure, cards } : null;
    }
    const { lines } = raw;
    const read = readLinesOf(proof, Array.isArray(lines) ? lines.map((l) => twinOf(proof, String(l))) : lines);
    const reasons = read && readReasons(raw.reasons, read.kind, GEO_FLAW_KINDS);
    return reasons ? { kind, ...figure, lines: read.lines, reasons } : null;
  }
  if (kind !== "order" && kind !== "critique") return null;
  const proof = dotProofOf(String(raw.proof));
  const size = proof?.sizes.find((s) => JSON.stringify(s) === JSON.stringify(numbers));
  if (!proof || !size) return null;
  if (kind === "order") {
    const { cards } = raw;
    const all = proof.steps.map((s) => s.id);
    return Array.isArray(cards) && sameList(cards, all) ? { kind, proof: proof.id, numbers: [...size], cards } : null;
  }
  const read = readLinesOf(proof, raw.lines);
  const reasons = read && readReasons(raw.reasons, read.kind, DOT_FLAWS);
  return reasons ? { kind, proof: proof.id, numbers: [...size], lines: read.lines, reasons } : null;
}
