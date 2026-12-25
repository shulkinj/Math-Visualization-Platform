import {
  equationTex,
  evalSide,
  parseEquation,
  playCode,
  ratTex,
  readMoveCode,
  shortestPath,
  status,
  type Equation,
  type MoveCode,
} from "../../core/algebra";
import { hashString, pick, shuffle, streamFor } from "../../core/math/random";
import { definePractice, drawDistinct, evenMix, type SkillId } from "../../core/practice";
import { MISTAKES, WRONG_STEPS, type WrongStep } from "./mistakes";
import { equationText, looksSame, numberText, slipsAt, slipsFor, type Slip } from "./slips";
import { labelOf, nextStep, playSteps, slipsInPlaceOf, solveFrom, type StepCode } from "./worked";

export type Mode = "explore" | "spot" | "avoid" | "shortest";

export interface Choice {
  text: string;
  /** The mistake this choice shows. The right one has none. */
  mistake?: string;
}
export interface Question {
  text: string;
  choices: Choice[];
}

export interface EquationProblem {
  mode: Mode;
  /** Written as the activity's own Equation setting is. */
  equation: string;
  skill: SkillId;
  /** Explore: asked once the equation is finished. */
  questions?: Question[];
  /** Spot the mistake: the steps to play, and what might have gone wrong. */
  steps?: StepCode[];
  reasons?: WrongStep[];
  /** Shortest path: the fewest moves that finish it. */
  fewest?: number;
}
export interface EquationResponse {
  /** Every move so far. The checker plays them again instead of trusting an answer. */
  moves: MoveCode[];
  /** A wrong option the student chose, by its slip's key. */
  slip?: string;
  /** The choice made for each question so far. */
  answers?: number[];
  /** Which step was wrong, from 0, and why. */
  spotted?: { step: number; reason: string };
}

/** Far more than anyone needs, so wandering is fine but a page can't send without end. */
const MOST_MOVES = 500;

const MODES: { id: Mode; label: string; about: string }[] = [
  {
    id: "explore",
    label: "Explore",
    about: "Click freely to solve it, then answer two questions about what happened.",
  },
  {
    id: "spot",
    label: "Spot the mistake",
    about: "Watch it being solved with one mistake. Find the step, then say what went wrong.",
  },
  {
    id: "avoid",
    label: "Avoid the mistake",
    about: "Solve it by choosing moves. Some of the options are common mistakes.",
  },
  { id: "shortest", label: "Shortest path", about: "Solve it in the fewest moves. A few of the options are mistakes." },
];

const LEVELS: { id: number; label: string; skill: SkillId }[] = [
  { id: 1, label: "One step", skill: "eq.one-step" },
  { id: 2, label: "Two steps", skill: "eq.two-step" },
  { id: 3, label: "x on both sides", skill: "eq.both-sides" },
  { id: 4, label: "Parentheses", skill: "eq.parentheses" },
  { id: 5, label: "Fractions", skill: "eq.fractions" },
  { id: 6, label: "No solution, or every number?", skill: "eq.special-cases" },
];

const read = (text: string): Equation => {
  const r = parseEquation(text);
  if (!r.ok) throw new Error(`Not an equation: ${text}`);
  return r.eq;
};

/* ---------------------------------------------------------------- making problems */

/** "+ 5", "- 3", or nothing for 0. */
const plus = (n: number) => (n === 0 ? "" : ` ${n < 0 ? "-" : "+"} ${Math.abs(n)}`);
const times = (m: number, body = "x") => (m === 1 ? body : m === -1 ? `-${body}` : `${m}${body}`);

type Shape =
  | "add"
  | "times"
  | "over"
  | "times-add"
  | "like"
  | "minus-times"
  | "over-add"
  | "both"
  | "group"
  | "group-both"
  | "group-over"
  | "group-over-both"
  | "part-of-x"
  | "none"
  | "all"
  | "ordinary";
const SHAPES: Record<number, Shape[]> = {
  1: ["add", "times", "over"],
  2: ["times-add", "minus-times", "like", "over-add"],
  3: ["both"],
  4: ["group", "group-both"],
  5: ["group-over", "group-over-both", "part-of-x"],
  6: ["none", "all", "ordinary"],
};

/** Both sides of an equation of this shape whose solution is x, when it has one. */
function build(rand: () => number, shape: Shape): [string, string] | null {
  const whole = (lo: number, hi: number) => lo + Math.floor(rand() * (hi - lo + 1));
  const nonzero = (size: number) => whole(1, size) * (rand() < 0.5 ? -1 : 1);
  const x = nonzero(10);
  const b = nonzero(9);
  const a = whole(2, 9);
  switch (shape) {
    case "add":
      return [`x${plus(b)}`, `${x + b}`];
    case "times": {
      const m = rand() < 0.3 ? -a : a;
      return [times(m), `${m * x}`];
    }
    case "over":
      return [`x/${a}`, `${x}`]; // x here is the right side, so the solution is a·x
    case "times-add":
      return [`${times(a)}${plus(b)}`, `${a * x + b}`];
    case "like": {
      const d = nonzero(8);
      const m = a + d;
      return m < 2 ? null : [`${times(a)} ${d < 0 ? "-" : "+"} ${times(Math.abs(d))}`, `${m * x}`];
    }
    case "minus-times":
      return [`${Math.abs(b)} - ${times(a)}`, `${Math.abs(b) - a * x}`];
    case "over-add":
      return [`x/${a}${plus(b)}`, `${x + b}`];
    case "both": {
      const d = nonzero(8);
      return a === d ? null : [`${times(a)}${plus(b)}`, `${times(d)}${plus(a * x + b - d * x)}`];
    }
    case "group": {
      const g = whole(2, 6) * (rand() < 0.25 ? -1 : 1);
      return x + b === 0 ? null : [times(g, `(x${plus(b)})`), `${g * (x + b)}`];
    }
    case "group-both": {
      const d = nonzero(6);
      const g = whole(2, 5);
      return g === d ? null : [times(g, `(x${plus(b)})`), `${times(d)}${plus(g * (x + b) - d * x)}`];
    }
    case "group-over": {
      const n = whole(2, 6);
      return [`(x${plus(b)})/${n}`, `${x}`];
    }
    case "group-over-both": {
      const n = whole(2, 5);
      return (x + b) % n === 0 ? [`(x${plus(b)})/${n}`, `x${plus((x + b) / n - x)}`] : null;
    }
    case "part-of-x": {
      const [p, q] = pick(rand, [
        [2, 3],
        [3, 4],
        [2, 5],
        [3, 5],
        [3, 2],
      ]);
      return x % q === 0 ? [`${p}x/${q}${plus(b)}`, `${(p * x) / q + b}`] : null;
    }
    case "none":
    case "all": {
      const g = whole(2, 6);
      const off = shape === "all" ? 0 : nonzero(6);
      return [times(g, `(x${plus(b)})`), `${times(g)}${plus(g * b + off)}`];
    }
    case "ordinary": {
      const g = whole(2, 6);
      const d = whole(2, 6);
      return g === d ? null : [times(g, `(x${plus(b)})`), `${times(d)}${plus(g * (x + b) - d * x)}`];
    }
  }
}

/* ---------------------------------------------------------------- Explore: questions */

const $ = (tex: string) => `$${tex}$`;
const ask = (rand: () => number, text: string, choices: Choice[]): Question => ({
  text,
  choices: shuffle(rand, choices),
});

/** Which first move helps, and keeps both sides equal? */
function firstMove(rand: () => number, eq: Equation): Question | null {
  const step = nextStep(eq, "both");
  if (step?.do !== "item") return null;
  const wrong = slipsAt(eq).filter((s) => s.side === step.side && s.at === step.at);
  const slip = (id: WrongStep) => wrong.find((s) => s.mistake === id);
  const label = labelOf(eq, step);
  const text = `Which is a good first move for ${$(equationTex(eq))}?`;
  if (step.key === "dist") {
    if (!slip("distributed-to-first-term-only")) return null;
    const by = /\$.*\$/.exec(label)![0];
    return ask(rand, text, [
      { text: `Multiply every term in the parentheses by ${by}` },
      { text: `Multiply only the first term in the parentheses by ${by}`, mistake: "distributed-to-first-term-only" },
      { text: "Take the parentheses away and leave the terms as they are", mistake: "undid-the-wrong-way" },
    ]);
  }
  const half = slip("one-side-only");
  if (!half) return null;
  const other =
    step.key === "both"
      ? {
          text: label.startsWith("Subtract")
            ? label.replace("Subtract", "Add").replace("from", "to")
            : label.replace("Add", "Subtract").replace("to both", "from both"),
          mistake: "undid-the-wrong-way",
        }
      : wrong
          .filter((s) => s.mistake === "subtracted-instead-of-dividing" || s.mistake === "repeated-instead-of-undoing")
          .map((s) => ({ text: s.label, mistake: s.mistake as string }))[0];
  return other ? ask(rand, text, [{ text: label }, { text: half.label, mistake: half.mistake }, other]) : null;
}

/** Which equation has the same solution? */
function sameSolution(rand: () => number, eq: Equation): Question | null {
  const step = nextStep(eq, "across");
  if (!step) return null;
  const right = playCode(eq, step)!.result;
  const wrong: Slip[] = [];
  for (const s of shuffle(rand, slipsAt(eq)))
    if (wrong.length < 2 && !wrong.some((w) => w.mistake === s.mistake || looksSame(w.result, s.result))) wrong.push(s);
  if (wrong.length < 2) return null;
  return ask(rand, `Which equation has the same solutions as ${$(equationTex(eq))}?`, [
    { text: $(equationTex(right)) },
    ...wrong.map((s) => ({ text: $(equationTex(s.result)), mistake: s.mistake as string })),
  ]);
}

/** What makes it a solution? */
function whyRight(rand: () => number, eq: Equation, last: Equation): Question | null {
  const end = status(last);
  if (end.kind !== "solved") return null;
  const x = ratTex(end.value);
  const both = ratTex(evalSide(eq.left, end.value));
  return ask(rand, `How can you be sure ${$(`x = ${x}`)} is right?`, [
    { text: `Put ${$(x)} in for $x$ in ${$(equationTex(eq))}. Both sides equal ${$(both)}.` },
    {
      text: `Put ${$(x)} in for $x$ in ${$(equationTex(eq))}. Both sides equal ${$(both === "0" ? "1" : "0")}.`,
      mistake: "misread-a-solution",
    },
    { text: "The last step has $x$ by itself, so it has to be right.", mistake: "misread-a-solution" },
  ]);
}

/** The x's are gone. What does that mean? */
function whatIsLeft(rand: () => number, eq: Equation, last: Equation): Question | null {
  const end = status(last).kind;
  if (end !== "none" && end !== "all") return null;
  const wrong = "mixed-up-none-and-every";
  return ask(rand, `The $x$'s cancelled out. What does that tell you about ${$(equationTex(eq))}?`, [
    { text: "No number works for $x$", ...(end === "all" && { mistake: wrong }) },
    { text: "Every number works for $x$", ...(end === "none" && { mistake: wrong }) },
    { text: "The answer is $x = 0$", mistake: "gave-a-number-when-x-cancels" },
  ]);
}

function questionsFor(rand: () => number, eq: Equation): Question[] | null {
  const steps = solveFrom(eq, "across");
  if (!steps) return null;
  const last = playSteps(eq, steps)!.at(-1)!.result;
  const must = whatIsLeft(rand, eq, last);
  const rest = shuffle(rand, [firstMove, sameSolution, whyRight]).flatMap((make) => make(rand, eq, last) ?? []);
  const questions = [...rest.slice(0, must ? 1 : 2), ...(must ? [must] : [])];
  return questions.length === 2 ? questions : null;
}

/* ---------------------------------------------------------------- Spot the mistake: a worked solution with one slip */

function spoiled(rand: () => number, eq: Equation): Pick<EquationProblem, "steps" | "reasons"> | null {
  const moving = rand() < 0.5 ? "across" : "both";
  const good = solveFrom(eq, moving);
  if (!good) return null;
  let now = eq;
  const chances = good.flatMap((step, i) => {
    const here = now;
    now = playCode(now, step)!.result;
    return slipsInPlaceOf(here, step).map((slip) => ({ slip, i, here }));
  });
  if (!chances.length) return null;
  // Choose the kind of mistake first, so the ones that could happen more often don't crowd out the rest.
  const kind = pick(rand, [...new Set(chances.map((c) => c.slip.mistake))]);
  const { slip, i, here } = pick(
    rand,
    chances.filter((c) => c.slip.mistake === kind),
  );
  const rest = solveFrom(slip.result, moving);
  if (!rest) return null;
  const end = status(playSteps(slip.result, rest)?.at(-1)?.result ?? slip.result);
  if (end.kind === "solved" && (Math.abs(end.value.n) > 99 || end.value.d > 12)) return null;
  // Never offer a second explanation that is also true.
  const alsoTrue = new Set(
    slipsAt(here)
      .filter((s) => looksSame(s.result, slip.result))
      .map((s) => s.mistake),
  );
  const others = (Object.keys(WRONG_STEPS) as WrongStep[]).filter((m) => m !== kind && !alsoTrue.has(m));
  return {
    steps: [...good.slice(0, i), { do: "slip", key: slip.key }, ...rest],
    reasons: shuffle(rand, [kind, ...shuffle(rand, others).slice(0, 2)]),
  };
}

/* ---------------------------------------------------------------- Avoid and Shortest path: wrong options */

/** The wrong options to show among the real ones. The same equation and selection always give the same ones. */
export function trapsFor(problem: EquationProblem, eq: Equation, itemId: string | null, real: Equation[]): Slip[] {
  const found = slipsFor(eq, itemId).filter((s) => !real.some((r) => looksSame(r, s.result)));
  const different = found.filter((s, i) => !found.slice(0, i).some((t) => looksSame(t.result, s.result)));
  const place = itemId === null ? "whole" : [...eq.left, ...eq.right].findIndex((i) => i.id === itemId);
  const rand = streamFor(`practice-traps-${equationText(eq)}-${place}`, hashString(problem.equation));
  if (problem.mode === "shortest" && rand() > 0.35) return [];
  return shuffle(rand, different).slice(0, problem.mode === "avoid" ? 2 : 1);
}

function problemFor(rand: () => number, mode: Mode, equation: string, skill: SkillId): EquationProblem | null {
  const eq = read(equation);
  const base = { mode, equation, skill };
  if (mode === "explore") {
    const questions = questionsFor(rand, eq);
    return questions && { ...base, questions };
  }
  if (mode === "spot") {
    const steps = spoiled(rand, eq);
    return steps && { ...base, ...steps };
  }
  if (mode === "avoid") return base;
  const fewest = shortestPath(eq, 7, 6000);
  return fewest === null ? null : { ...base, fewest };
}

/* ---------------------------------------------------------------- the activity */

const fewMoves = (n: number) => `${n} ${n === 1 ? "move" : "moves"}`;
const small = (n: unknown, below: number): n is number =>
  Number.isInteger(n) && (n as number) >= 0 && (n as number) < below;

export default definePractice<EquationProblem, EquationResponse>({
  // Finding and explaining errors is its own skill, beside the kind of equation.
  skills: [...LEVELS.map((l) => l.skill), "eq.explain-steps"],
  levels: LEVELS.map(({ id, label }) => ({ id, label })),
  modes: MODES,
  tries: null,
  mistakes: MISTAKES,

  generate({ seed, mode: wanted, level, count }) {
    const mode = MODES.find((m) => m.id === wanted)?.id ?? "explore";
    const rand = streamFor(`practice-equations-${mode}-${level}`, seed);
    const shapes = evenMix(rand, SHAPES[level] ?? SHAPES[1], count);
    const { skill } = LEVELS.find((l) => l.id === level) ?? LEVELS[0];
    return drawDistinct(count, (i) => {
      const sides = build(rand, shapes[i]);
      if (!sides) return null;
      const equation = (rand() < 0.25 ? [sides[1], sides[0]] : sides).join(" = ");
      if (/\d{3}/.test(equation)) return null; // keep it to mental arithmetic
      return problemFor(rand, mode, equation, skill);
    });
  },

  parseResponse(raw) {
    if (typeof raw !== "object" || raw === null) return null;
    const { moves, slip, answers, spotted } = raw as Record<string, unknown>;
    if (!Array.isArray(moves) || moves.length > MOST_MOVES) return null;
    const codes = moves.map(readMoveCode);
    if (!codes.every((m) => m !== null)) return null;
    const out: EquationResponse = { moves: codes };
    if (slip !== undefined) {
      if (typeof slip !== "string" || slip.length > 80) return null;
      out.slip = slip;
    }
    if (answers !== undefined) {
      if (!Array.isArray(answers) || answers.length > 5 || !answers.every((a) => small(a, 10))) return null;
      out.answers = answers;
    }
    if (spotted !== undefined) {
      const { step, reason } = (spotted ?? {}) as Record<string, unknown>;
      if (!small(step, 50) || typeof reason !== "string" || reason.length > 60) return null;
      out.spotted = { step, reason };
    }
    return out;
  },

  check(problem, { moves, slip, answers, spotted }) {
    const { mode, equation, skill } = problem;
    const skills: SkillId[] = mode === "explore" || mode === "spot" ? [skill, "eq.explain-steps"] : [skill];
    const wrong = (detail: string, mistake?: string) => ({
      correct: false,
      skills,
      detail,
      ...(mistake && { mistake }),
    });

    if (mode === "spot") {
      const at = problem.steps!.findIndex((s) => s.do === "slip");
      const line = playSteps(read(equation), problem.steps!)![at];
      if (!spotted) return wrong("Not finished");
      const { name } = WRONG_STEPS[spotted.reason as WrongStep] ?? { name: "?" };
      const detail = `Step ${spotted.step + 1}: “${name}”`;
      if (spotted.step !== at) return wrong(detail, "picked-a-correct-step");
      if (spotted.reason !== line.slip!.mistake) return wrong(detail, "misnamed-the-mistake");
      return { correct: true, skills, detail };
    }

    const path = replay(equation, moves);
    if (path.length !== moves.length + 1) return wrong("Not finished");
    const last = path[path.length - 1];
    if (slip !== undefined) {
      const chosen = mode === "explore" ? undefined : slipsAt(last).find((s) => s.key === slip);
      return chosen
        ? wrong(`Chose ${equationText(chosen.result)} after ${equationText(last)}`, chosen.mistake)
        : wrong("Not finished");
    }
    const end = status(last);
    if (end.kind === "solving") return wrong("Not finished");
    const answer =
      end.kind === "solved"
        ? `x = ${numberText(end.value)}`
        : end.kind === "none"
          ? "No solution"
          : "Every number works";
    const detail = `${answer}, in ${fewMoves(moves.length)}`;

    if (mode === "explore") {
      const questions = problem.questions!;
      // A wrong answer is sent as soon as it's given, before the later questions are asked.
      const chosen = questions
        .slice(0, answers?.length ?? 0)
        .map((q, i) => q.choices[answers![i]] as Choice | undefined);
      if ((answers?.length ?? 0) > questions.length || chosen.includes(undefined)) return wrong("Not finished");
      const right = chosen.filter((c) => !c!.mistake).length;
      const said = `${detail}. ${right} of ${questions.length} questions right`;
      return right === questions.length
        ? { correct: true, skills, detail: said }
        : wrong(right === chosen.length ? "Not finished" : said, chosen.find((c) => c!.mistake)?.mistake);
    }
    if (mode === "shortest") {
      const compared = `${detail}. The fewest is ${problem.fewest}`;
      return moves.length <= problem.fewest!
        ? { correct: true, skills, detail: compared }
        : wrong(compared, "not-the-shortest-path");
    }
    return { correct: true, skills, detail };
  },

  describe: ({ equation }) => equation.replaceAll("-", "−"),
});

/** Every equation along a student's saved moves, up to the first that can't be played. For showing their work. */
export function replay(equation: string, moves: MoveCode[]): Equation[] {
  const out = [read(equation)];
  for (const m of moves) {
    const next = playCode(out[out.length - 1], m);
    if (!next) break;
    out.push(next.result);
  }
  return out;
}
