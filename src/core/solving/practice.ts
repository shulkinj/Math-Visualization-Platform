import {
  isStrict,
  playCode,
  rat,
  readMoveCode,
  shortestPath,
  status,
  type Equation,
  type MoveCode,
  type Order,
  type ParseResult,
  type Rat,
} from "../algebra";
import { hashString, pick, shuffle, streamFor } from "../math/random";
import { definePractice, drawDistinct, evenMix, type Checked, type PracticeModule, type SkillId } from "../practice";
import { WRONG_STEPS, type EquationMistake, type WrongStep } from "./mistakes";
import type { Choice, Question } from "./questions";
import { equationText, looksSame, slipsAt, slipsFor, solutionText, type Slip } from "./slips";
import { playSteps, slipsInPlaceOf, solveFrom, type StepCode } from "./worked";

export type Mode = "explore" | "spot" | "avoid" | "shortest";

/** A graph of an inequality's solutions on a number line. */
export interface Graph {
  end: number;
  /** A filled circle: the end is a solution too. */
  closed: boolean;
  dir: "left" | "right";
}

export interface SolvingProblem {
  mode: Mode;
  /** An equation or inequality, written as the activity's own setting is. */
  equation: string;
  skill: SkillId;
  /** Explore: asked once the equation is finished. */
  questions?: Question[];
  /** Spot the mistake: the steps to play, and what might have gone wrong. */
  steps?: StepCode[];
  reasons?: WrongStep[];
  /** Shortest path: the fewest moves that finish it. */
  fewest?: number;
  /** A situation the inequality describes, in plain text. */
  story?: string;
  /** Asked first, before the inequality is shown: which one fits the story? */
  setup?: Question;
  /** The solutions have to be graphed too. */
  graph?: true;
}
export interface SolvingResponse {
  /** Every move so far. The checker plays them again instead of trusting an answer. */
  moves: MoveCode[];
  /** A wrong option the student chose, by its slip's key. */
  slip?: string;
  /** The choice made for each question so far. */
  answers?: number[];
  /** Which step was wrong, from 0, and why. */
  spotted?: { step: number; reason: string };
  /** The choice made for `setup`. */
  setup?: number;
  graph?: Graph;
}

/**
 * Outside Shortest path, this many extra moves make a right answer "the long way". The usual methods take up to two
 * extra: distributing before dividing, or collecting x on the left when it's quicker on the right.
 */
const LONG_WAY = 3;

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
  {
    id: "shortest",
    label: "Shortest path",
    about: "Look for the way with the fewest moves. A few of the options are mistakes.",
  },
];

/** What a new problem starts from. */
export interface Draft {
  equation: string;
  story?: string;
  setup?: Question;
  /** Always asked in Explore, last. */
  mustAsk?: Question;
}

/** What makes equations practice different from inequalities practice. */
export interface SolvingConfig<Shape extends string> {
  /** Names the random streams, so changing it changes every problem. */
  name: string;
  read: (text: string) => ParseResult;
  /** `also` is what else a level gives evidence about. */
  levels: readonly { id: number; label: string; skill: SkillId; also?: readonly SkillId[]; shapes: readonly Shape[] }[];
  /** One problem of this shape, or null to try again. */
  make: (rand: () => number, shape: Shape) => Draft | null;
  /** Two questions for Explore, or null if there aren't two that fit. */
  ask: (rand: () => number, eq: Equation, last: Equation, draft: Draft) => Question[] | null;
  mistakes: Readonly<Record<string, EquationMistake>>;
  explainSkill: SkillId;
  /** Given when solutions are graphed, in Explore and Avoid the mistake. */
  graphSkill?: SkillId;
  /** Mistakes that are about one skill in particular. */
  evidence?: Readonly<Record<string, SkillId>>;
}

/* ---------------------------------------------------------------- graphs */

export const orderOf = ({ closed, dir }: Graph): Order =>
  dir === "left" ? (closed ? "<=" : "<") : closed ? ">=" : ">";

/** What's wrong with a graph, the most important first, or null if it's right. */
export function graphMistake(graph: Graph, value: Rat, rel: Order): string | null {
  if (value.d !== 1 || graph.end !== value.n) return "graphed-the-wrong-number";
  if ((graph.dir === "left") !== rel.startsWith("<")) return "shaded-the-wrong-way";
  return graph.closed === isStrict(rel) ? "mixed-up-open-and-closed" : null;
}
/** Only whole numbers can be clicked on the number line. */
const canGraph = (eq: Equation) => {
  const steps = solveFrom(eq, "across");
  const end = steps && status(playSteps(eq, steps)!.at(-1)!.result);
  return !!end && end.kind === "solved" && end.value.d === 1;
};

/* ---------------------------------------------------------------- Spot the mistake: a worked solution with one slip */

function spoiled(
  rand: () => number,
  eq: Equation,
  wrongSteps: readonly WrongStep[],
): Pick<SolvingProblem, "steps" | "reasons"> | null {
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
  const others = wrongSteps.filter((m) => m !== kind && !alsoTrue.has(m));
  return {
    steps: [...good.slice(0, i), { do: "slip", key: slip.key }, ...rest],
    reasons: shuffle(rand, [kind, ...shuffle(rand, others).slice(0, 2)]),
  };
}

/* ---------------------------------------------------------------- Avoid and Shortest path: wrong options */

/** The wrong options to show among the real ones. The same equation and selection always give the same ones. */
export function trapsFor(problem: SolvingProblem, eq: Equation, itemId: string | null, real: Equation[]): Slip[] {
  const found = slipsFor(eq, itemId).filter((s) => !real.some((r) => looksSame(r, s.result)));
  const different = found.filter((s, i) => !found.slice(0, i).some((t) => looksSame(t.result, s.result)));
  const place = itemId === null ? "whole" : [...eq.left, ...eq.right].findIndex((i) => i.id === itemId);
  const rand = streamFor(`practice-traps-${equationText(eq)}-${place}`, hashString(problem.equation));
  if (problem.mode === "shortest" && rand() > 0.35) return [];
  const mixed = shuffle(rand, different);
  // Forgetting to reverse the sign matters most, so it's always offered where it could happen.
  const first = mixed.filter((s) => s.mistake === "kept-sign-direction");
  return [...first, ...mixed.filter((s) => !first.includes(s))].slice(0, problem.mode === "avoid" ? 2 : 1);
}

/* ---------------------------------------------------------------- the activity */

const fewMoves = (n: number) => `${n} ${n === 1 ? "move" : "moves"}`;
const small = (n: unknown, below: number): n is number =>
  Number.isInteger(n) && (n as number) >= 0 && (n as number) < below;
const plain = (text: string) =>
  text
    .replaceAll("$", "")
    .replaceAll("\\le", "≤")
    .replaceAll("\\ge", "≥")
    .replace(/\\(left|right)/g, "");

/** Practice for solving by clicking, in four modes. */
export function solvingPractice<Shape extends string>(
  config: SolvingConfig<Shape>,
): PracticeModule<SolvingProblem, SolvingResponse> {
  const read = (text: string): Equation => {
    const r = config.read(text);
    if (!r.ok) throw new Error(`Can't read ${text}: ${r.error}`);
    return r.eq;
  };
  const wrongSteps = (Object.keys(WRONG_STEPS) as WrongStep[]).filter((m) => m in config.mistakes);

  function problemFor(rand: () => number, mode: Mode, draft: Draft, skill: SkillId): SolvingProblem | null {
    const { equation, story, setup } = draft;
    const eq = read(equation);
    const base: SolvingProblem = { mode, equation, skill, ...(story && { story }) };
    if (mode === "spot") {
      const steps = spoiled(rand, eq, wrongSteps);
      return steps && { ...base, ...steps };
    }
    if (setup) base.setup = setup;
    if (config.graphSkill && mode !== "shortest" && canGraph(eq)) base.graph = true;
    if (mode === "avoid") return base;
    if (mode === "explore") {
      const steps = solveFrom(eq, "across");
      const questions = steps && config.ask(rand, eq, playSteps(eq, steps)!.at(-1)!.result, draft);
      return questions && { ...base, questions };
    }
    const fewest = shortestPath(eq, 7, 6000);
    return fewest === null ? null : { ...base, fewest };
  }

  return definePractice<SolvingProblem, SolvingResponse>({
    skills: [
      ...new Set([
        ...config.levels.flatMap((l) => [l.skill, ...(l.also ?? [])]),
        ...(config.graphSkill ? [config.graphSkill] : []),
        ...Object.values(config.evidence ?? {}),
        // Finding and explaining errors is its own skill, beside the kind of problem.
        config.explainSkill,
      ]),
    ],
    levels: config.levels.map(({ id, label }) => ({ id, label })),
    modes: MODES,
    tries: null,
    mistakes: config.mistakes,

    generate({ seed, mode: wanted, level, count }) {
      const mode = MODES.find((m) => m.id === wanted)?.id ?? "explore";
      const rand = streamFor(`practice-${config.name}-${mode}-${level}`, seed);
      const { skill, shapes } = config.levels.find((l) => l.id === level) ?? config.levels[0];
      const mix = evenMix(rand, shapes, count);
      return drawDistinct(count, (i) => {
        const draft = config.make(rand, mix[i]);
        return draft && problemFor(rand, mode, draft, skill);
      });
    },

    parseResponse(raw) {
      if (typeof raw !== "object" || raw === null) return null;
      const { moves, slip, answers, spotted, setup, graph } = raw as Record<string, unknown>;
      if (!Array.isArray(moves) || moves.length > MOST_MOVES) return null;
      const codes = moves.map(readMoveCode);
      if (!codes.every((m) => m !== null)) return null;
      const out: SolvingResponse = { moves: codes };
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
      if (setup !== undefined) {
        if (!small(setup, 10)) return null;
        out.setup = setup;
      }
      if (graph !== undefined) {
        const { end, closed, dir } = (graph ?? {}) as Record<string, unknown>;
        if (!Number.isSafeInteger(end) || typeof closed !== "boolean" || (dir !== "left" && dir !== "right"))
          return null;
        out.graph = { end: end as number, closed, dir };
      }
      return out;
    },

    check(problem, { moves, slip, answers, spotted, setup, graph }) {
      const { mode, equation, skill } = problem;
      const level = config.levels.find((l) => l.skill === skill);
      const skills: SkillId[] = [
        skill,
        ...(level?.also ?? []),
        ...(problem.graph && config.graphSkill ? [config.graphSkill] : []),
        ...(mode === "explore" || mode === "spot" ? [config.explainSkill] : []),
      ];
      const wrong = (detail: string, mistake?: string) => ({
        correct: false,
        // A recognized mistake says more about its own skill than about everything the problem uses.
        skills: mistake && config.evidence?.[mistake] ? [config.evidence[mistake]] : skills,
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

      if (problem.setup) {
        const chosen = setup === undefined ? undefined : (problem.setup.choices[setup] as Choice | undefined);
        if (!chosen) return wrong("Not finished");
        if (chosen.mistake) return wrong(`Chose ${plain(chosen.text)} for the story`, chosen.mistake);
      }
      const path = replay(read, equation, moves);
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
          ? solutionText(end.value, end.rel)
          : end.kind === "none"
            ? "No solution"
            : "Every number works";
      const detail = `${answer}, in ${fewMoves(moves.length)}`;
      const right = (said: string): Checked => {
        // Turning the equation around is only tidying.
        const needed = moves.filter((m) => m.do !== "whole" || m.key !== "swap").length;
        const long =
          mode === "shortest"
            ? moves.length > problem.fewest!
            : // Only looks for a path that much shorter, which is quick, instead of for the shortest.
              needed > LONG_WAY && shortestPath(read(equation), Math.min(7, needed - LONG_WAY), 6000) !== null;
        return { correct: true, skills, detail: said, ...(long && { longWay: true }) };
      };

      if (problem.graph && end.kind === "solved" && end.rel) {
        if (!graph) return wrong("Not finished");
        const said = `${detail}. Graphed ${solutionText(rat(graph.end), orderOf(graph))}`;
        const mistake = graphMistake(graph, end.value, end.rel);
        if (mistake) return wrong(said, mistake);
      }

      if (mode === "explore") {
        const questions = problem.questions!;
        // A wrong answer is sent as soon as it's given, before the later questions are asked.
        const chosen = questions
          .slice(0, answers?.length ?? 0)
          .map((q, i) => q.choices[answers![i]] as Choice | undefined);
        if ((answers?.length ?? 0) > questions.length || chosen.includes(undefined)) return wrong("Not finished");
        const correct = chosen.filter((c) => !c!.mistake).length;
        const said = `${detail}. ${correct} of ${questions.length} questions right`;
        return correct === questions.length
          ? right(said)
          : wrong(correct === chosen.length ? "Not finished" : said, chosen.find((c) => c!.mistake)?.mistake);
      }
      return right(mode === "shortest" ? `${detail}. The fewest is ${problem.fewest}` : detail);
    },

    quick({ mode, fewest, story }, correct) {
      const reading = story ? 4 : 0;
      // Even after skipping to the end, there are steps to read and two choices to make.
      if (mode === "spot") return reading + 6;
      if (!correct) return reading + 3;
      if (mode === "shortest") return reading + 2 + 2 * (fewest ?? 1);
      // Explore has two questions after the solving.
      return reading + (mode === "explore" ? 10 : 6);
    },

    describe: ({ equation }) => equation.replaceAll("-", "−").replaceAll("<=", "≤").replaceAll(">=", "≥"),
  });
}

/** Every equation along a student's saved moves, up to the first that can't be played. For showing their work. */
export function replay(read: (text: string) => Equation, equation: string, moves: MoveCode[]): Equation[] {
  const out = [read(equation)];
  for (const m of moves) {
    const next = playCode(out[out.length - 1], m);
    if (!next) break;
    out.push(next.result);
  }
  return out;
}
