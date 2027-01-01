import {
  alwaysHolds,
  draw,
  fits,
  givenCount,
  letterOf,
  namesFor,
  readAnswer,
  readPlace,
  readSteps,
  slipIn,
  type Start,
  type Step,
  type XY,
} from "../../core/constructions";
import { pick, shuffle, streamFor } from "../../core/math/random";
import { definePractice, drawDistinct, evenMix, type Checked } from "../../core/practice";
import { checkSpotted, parseSpotted, puzzleModeOf, puzzleModes, SPOT_MISTAKES, type Spotted } from "../../core/puzzles";
import { ALL_FLAWS, FLAW_NAMES, LIKE } from "./flaws";
import {
  almostRight,
  cornersOf,
  flawOf,
  goalOf,
  isBuilt,
  isReviewed,
  isTask,
  isVersion,
  LEVELS,
  makePoints,
  pickVersion,
  pointsFit,
  skillOf,
  startOf,
  toolsOf,
  type BuiltTask,
  type Flaw,
  type ReviewedTask,
  type Task,
} from "./work";
import type { Slip } from "../../core/constructions";

export interface BuildProblem {
  kind: "build";
  task: BuiltTask;
  points: XY[];
}
/** A classmate's construction with one bad step. Which one is bad is worked out from the steps, never stored. */
export interface ReviewProblem {
  kind: "review";
  task: ReviewedTask;
  points: XY[];
  steps: Step[];
  reasons: Slip[];
}
export type RulerProblem = BuildProblem | ReviewProblem;

/** Where the student left the given points, what they did, and what they pointed to. */
export interface Built {
  points: XY[];
  steps: Step[];
  answer: number[];
}
export type RulerResponse = Built | { spotted: Spotted<Slip> };

export const startFor = ({ task, points }: RulerProblem): Start => startOf(task, points);
export const flawIn = ({ task, points, steps }: ReviewProblem): Flaw => flawOf(task, points, steps)!;

/* ---- checking ---- */

type Marked = Omit<Checked, "skills">;

function checkBuilt({ task, points: given }: BuildProblem, { points, steps, answer }: Built): Marked {
  // Given points can be dragged, so the same number of them can be anywhere.
  if (points.length !== given.length || answer.length !== cornersOf(task)) return { correct: false };
  // Tools that do several steps at once are only for the levels that have them.
  const tools = toolsOf(task);
  if (steps.some((s) => (s.make === "halve" || s.make === "split") && !tools.includes(s.make)))
    return { correct: false };
  const start = startOf(task, points);
  if (!fits(start, steps, answer)) return { correct: false };
  const figure = draw(start, steps);
  if (answer.some((id) => figure[id]?.kind !== "point")) return { correct: false };
  const detail = answer.length > 1 ? saysWhich(start, steps, answer) : saysWhat(start, steps, answer[0]);
  const goal = goalOf(task);
  if (alwaysHolds(start, steps, answer, goal, 1)) return { correct: true, detail };
  const almost = almostRight(task, start, steps, answer);
  if (almost) return { correct: false, detail, mistake: almost };
  return {
    correct: false,
    detail,
    mistake: slipIn(start, steps, answer, goal, 1) ?? (answer.length > 1 ? "not-those-corners" : "not-that-point"),
  };
}

const countOf = (steps: readonly Step[]) => `${steps.length} ${steps.length === 1 ? "step" : "steps"}`;
const saysWhich = (start: Start, steps: readonly Step[], answer: readonly number[]) =>
  `Pointed to ${answer.map((id) => letterOf(start, steps, id)).join(", ")} (${countOf(steps)})`;
/** What was pointed to, for a teacher. */
function saysWhat(start: Start, steps: readonly Step[], id: number): string {
  const step = steps[id - givenCount(start)] as Step | undefined;
  if (!step) return `Pointed to ${letterOf(start, steps, id)}, which was already there`;
  return `Pointed to ${namesFor(start, steps).step(step, id).replace("Point ", "")} (${countOf(steps)})`;
}

export default definePractice<RulerProblem, RulerResponse>({
  skills: [...LEVELS.map((l) => l.skill), "proof.find-flaw"],
  levels: LEVELS.map(({ label }, i) => ({ id: i + 1, label })),
  modes: puzzleModes({
    solve: "Construct what's asked with a compass and a ruler that has no numbers, then point to it.",
    spot: "Watch a classmate's construction with one bad step. Find that step, and say what's wrong with it.",
  }).map((m) => (m.id === "solve" ? { ...m, label: "Build it" } : m)),
  tries: null,
  mistakes: {
    "by-eye": {
      teacher: "Placed a point by eye",
      student: "It may look right, but part of it was placed by eye. What could you draw to make it exact?",
    },
    "changed-width": {
      teacher: "Drew a circle with the wrong compass width",
      student: "One circle has the wrong compass width. Which length should each circle copy?",
    },
    "wrong-center": {
      teacher: "Put the compass needle on the wrong point",
      student: "One circle is around the wrong point. Which point should the length start from?",
    },
    "wrong-crossing": {
      teacher: "Used the wrong crossing",
      student: "That isn't the crossing you need. Look at where else things cross.",
    },
    "swapped-lengths": {
      teacher: "Used the right two lengths, but swapped them",
      student: "Those are the right two lengths, but they're swapped. Which one should start at A?",
    },
    "even-but-elsewhere": {
      teacher: "Found a place as far from A as from B, but not the one asked for",
      student: "That point is as far from A as from B. But it isn't on the line the question asks about.",
    },
    "uneven-sides": {
      teacher: "Started from two points that aren't the same distance from the corner",
      student: "Your point is as far from B as from C. But are B and C the same distance from A?",
    },
    "even-not-upright": {
      teacher: "Found a place as far from A as from B, not one straight up or down from A",
      student: "That point is as far from A as from B. Which two points have A exactly halfway between them?",
    },
    "across-not-on-line": {
      teacher: "Found a place straight across from C, but not the one on the line",
      student: "The line from C to that point does make a right angle. But the point has to be on the line itself.",
    },
    "one-step-corners": {
      teacher: "Used the hexagon's next corners for the triangle",
      student:
        "Those corners are only one compass step from B, like a hexagon's. How many steps apart are a triangle's corners?",
    },
    "not-square": {
      teacher: "Made a four-sided shape with right angles, but sides that don't match",
      student:
        "Those corners make a rectangle, but its sides don't all match. What's exactly halfway between B and the corner across from it?",
    },
    "quarter-not-eighth": {
      teacher: "Found a square's next corner, not an octagon's",
      student: "That's the next corner of a square. An octagon has one more corner exactly halfway there.",
    },
    "not-those-corners": {
      teacher: "Pointed to corners that aren't the ones asked for",
      student: "Those aren't the corners asked for. Every side has to be the same length, all the way around.",
    },
    "not-that-point": {
      teacher: "Pointed to a point that isn't the one asked for",
      student: "That point isn't the one asked for. Read the question again, and check each length it needs.",
    },
    ...SPOT_MISTAKES,
    "picked-a-correct-step": {
      ...SPOT_MISTAKES["picked-a-correct-step"],
      student:
        "That step is fine. For each circle, check its center and its width. For each point, check how it was found.",
    },
  },

  generate({ seed, level, count, mode: asked }) {
    const mode = puzzleModeOf(asked);
    const rand = streamFor(`no-numbers-allowed-${mode}-${level}`, seed);
    const { rules } = LEVELS[level - 1] ?? LEVELS[0];
    if (mode === "spot") {
      const slips = evenMix(rand, ALL_FLAWS, count);
      const tasks = evenMix(rand, rules.reviewed.filter(isReviewed), count);
      return drawDistinct(count, (i) => {
        const task = tasks[i];
        const points = makePoints(rand, task);
        const steps = points && pickVersion(rand, task, points, slips[i]);
        if (!steps) return null;
        // The kind most like it is always there, so the sort of step doesn't give it away.
        const like = [slips[i], LIKE[slips[i]]];
        const other = pick(
          rand,
          ALL_FLAWS.filter((f) => !like.includes(f)),
        );
        return { kind: "review", task, points, steps, reasons: shuffle(rand, [...like, other]) };
      });
    }
    const tasks = evenMix(rand, rules.built.filter(isBuilt), count);
    return drawDistinct(count, (i) => {
      const points = makePoints(rand, tasks[i]);
      return points && { kind: "build", task: tasks[i], points };
    });
  },

  parseResponse(raw) {
    const { points, steps, answer, spotted } = (raw ?? {}) as Record<string, unknown>;
    if (spotted !== undefined) {
      const read = steps === undefined ? parseSpotted(spotted, FLAW_NAMES) : null;
      return read && { spotted: read };
    }
    const [places, done, pointed] = [readPoints(points), readSteps(steps), readAnswer(answer)];
    return places && done && pointed ? { points: places, steps: done, answer: pointed } : null;
  },

  check(problem, response) {
    if (problem.kind === "review") {
      const fair = "spotted" in response && response.spotted.step < problem.steps.length;
      const { step, slip } = flawIn(problem);
      const marked = fair
        ? checkSpotted(response.spotted, { step, reason: slip }, FLAW_NAMES)
        : { correct: false as const };
      return { ...marked, skills: [skillOf(problem.task), "proof.find-flaw"] };
    }
    const marked = "steps" in response ? checkBuilt(problem, response) : { correct: false as const };
    return { ...marked, skills: [skillOf(problem.task)] };
  },

  // Every circle takes two choices and a swing, and then there's the point to choose.
  quick(problem, correct) {
    if (problem.kind === "review") return correct ? 6 : 3;
    if (!correct) return 3;
    return QUICK[problem.task];
  },

  describe: ({ kind, task }) => (kind === "review" ? `A classmate's construction: ${ABOUT[task]}` : ABOUT[task]),
});

const QUICK: Record<BuiltTask, number> = {
  equal: 5,
  copy: 4,
  join: 7,
  double: 4,
  triple: 6,
  triangle: 7,
  middle: 6,
  quarter: 11,
  "half-angle": 7,
  fair: 6,
  upright: 7,
  drop: 6,
  "copy-angle": 9,
  parallel: 6,
  hexagon: 10,
  third: 7,
  square: 8,
  eighth: 8,
};

const ABOUT: Record<Task, string> = {
  equal: "an equal-sided triangle on a segment",
  copy: "a segment copied onto a line",
  join: "two segments laid end to end on a line",
  double: "a segment made twice as long",
  triple: "a segment made three times as long",
  triangle: "a triangle from three lengths",
  middle: "the middle of a segment",
  quarter: "a quarter of a segment",
  "half-angle": "half an angle",
  fair: "a place on a line, as far from A as from B",
  "middle-by": "the middle of a segment",
  "fair-by": "a place on a line, as far from A as from B",
  upright: "a right angle at a point on a line",
  drop: "a right angle from a point to a line",
  "copy-angle": "an angle copied onto another line",
  parallel: "a parallel line through a point",
  "upright-by": "a right angle at a point on a line",
  "parallel-by": "a parallel line through a point",
  hexagon: "a hexagon inside a circle",
  third: "an equal-sided triangle inside a circle",
  square: "a square inside a circle",
  eighth: "the next corner of an octagon inside a circle",
  "square-by": "a square inside a circle",
};

/* ---- share links ---- */

const MOST_POINTS = 8;
function readPoints(raw: unknown): XY[] | null {
  if (!Array.isArray(raw) || raw.length > MOST_POINTS) return null;
  const points = raw.map(readPlace);
  return points.every((p) => p !== null) ? points : null;
}
export const writeProblem = (problem: RulerProblem): string => JSON.stringify(problem);

/** Reads the problem in a share link, which anyone can edit. Null unless it's one this activity could have made. */
export function readProblem(text: string): RulerProblem | null {
  let raw: Record<string, unknown>;
  try {
    raw = (JSON.parse(text) ?? {}) as Record<string, unknown>;
  } catch {
    return null;
  }
  const { task } = raw;
  const points = readPoints(raw.points);
  if (!isTask(task) || !points || !pointsFit(task, points)) return null;
  if (raw.kind === "build") return isBuilt(task) ? { kind: "build", task, points } : null;
  const steps = readSteps(raw.steps);
  if (raw.kind !== "review" || !isReviewed(task) || !steps || !isVersion(task, points, steps)) return null;
  const flaw = flawOf(task, points, steps);
  const { reasons } = raw;
  if (!flaw || !Array.isArray(reasons) || reasons.length !== 3 || new Set(reasons).size !== 3) return null;
  if (!reasons.every((r) => ALL_FLAWS.some((f) => f === r)) || !reasons.includes(flaw.slip)) return null;
  return { kind: "review", task, points, steps, reasons: reasons as Slip[] };
}
