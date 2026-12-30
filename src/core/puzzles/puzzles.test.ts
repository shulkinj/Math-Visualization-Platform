import { describe, expect, it } from "vitest";
import { shuffle, streamFor } from "../math/random";
import { definePractice, drawDistinct, evenMix, type SkillId } from "../practice";
import {
  checkSpotted,
  findAnswers,
  firstSquare,
  parseSpotted,
  puzzleModeOf,
  puzzleModes,
  SPOT_MISTAKES,
  squareAfter,
  threeReasons,
  tryPuzzle,
  walkProblem,
  wholeNumbers,
  type Spotted,
} from ".";

/*
 * A tiny made-up puzzle, to try the helpers together the way an activity will: put different numbers from 1 to 6 in
 * three boxes, given what each pair of neighbors adds up to.
 */
const REASONS = {
  sum: "The two numbers add up to something else",
  repeat: "Used a number twice",
  range: "Used a number that isn't from 1 to 6",
} as const;
type Reason = keyof typeof REASONS;

interface Boxes {
  sums: [number, number];
  /** Spot the mistake: what someone put in the boxes, one step at a time. */
  steps?: number[];
  reasons?: Reason[];
}
interface Answer {
  boxes?: number[];
  spotted?: Spotted<Reason>;
}

const solve = ({ sums }: Boxes) =>
  findAnswers<number>({
    most: 3,
    choices: (soFar) =>
      [1, 2, 3, 4, 5, 6].filter(
        (n) => !soFar.includes(n) && (soFar.length === 0 || soFar.at(-1)! + n === sums[soFar.length - 1]),
      ),
    isAnswer: (soFar) => soFar.length === 3,
  });

/** What broke a rule first. */
function mistakeIn(sums: readonly number[], boxes: readonly number[]): Spotted<Reason> | null {
  for (const [step, n] of boxes.entries()) {
    if (n < 1 || n > 6) return { step, reason: "range" };
    if (boxes.indexOf(n) < step) return { step, reason: "repeat" };
    if (step > 0 && boxes[step - 1] + n !== sums[step - 1]) return { step, reason: "sum" };
  }
  return null;
}

const skills: SkillId[] = ["facts.add-subtract", "logic.search"];

const practice = definePractice<Boxes, Answer>({
  skills,
  levels: [{ id: 1, label: "Three boxes" }],
  modes: puzzleModes({ solve: "Fill the boxes", spot: "Find the wrong step" }),
  tries: null,
  mistakes: SPOT_MISTAKES,
  generate({ seed, count, mode }) {
    const rand = streamFor(`boxes-${mode}`, seed);
    const places = evenMix(rand, [1, 2], count);
    return drawDistinct(count, (i) => {
      const [a, b, c] = shuffle(rand, [1, 2, 3, 4, 5, 6]);
      const puzzle = tryPuzzle({
        build: (): Boxes => ({ sums: [a + b, b + c] }),
        solve,
        fits: (_, [boxes]) => Math.max(...boxes) > 3,
      });
      if (!puzzle || puzzleModeOf(mode) !== "spot") return puzzle;
      const reasons = threeReasons(rand, "sum", Object.keys(REASONS) as Reason[]);
      const steps = [a, b, c].map((n, step) => (step === places[i] ? n + 1 : n));
      const truth = mistakeIn(puzzle.sums, steps);
      return reasons && truth?.reason === "sum" ? { ...puzzle, steps, reasons } : null;
    });
  },
  parseResponse(raw) {
    const { boxes, spotted } = (raw ?? {}) as Record<string, unknown>;
    if (spotted !== undefined) {
      const read = parseSpotted(spotted, REASONS);
      return read && { spotted: read };
    }
    const read = wholeNumbers(boxes, { most: 3, from: 1, to: 6 });
    return read && { boxes: read };
  },
  check({ sums, steps }, { boxes, spotted }) {
    if (steps && spotted) return { skills, ...checkSpotted(spotted, mistakeIn(sums, steps)!, REASONS) };
    return { skills, correct: !steps && boxes?.length === 3 && mistakeIn(sums, boxes) === null };
  },
  quick: () => 3,
  describe: ({ sums }) => `Neighbors add to ${sums.join(" and ")}`,
});

describe("a tiny puzzle made with the helpers", () => {
  const sets = (mode: string) =>
    Array.from({ length: 200 }, (_, seed) => practice.generate({ seed, level: 1, count: 4, mode }));

  it("always has exactly one answer, found by trying every way to fill the boxes", () => {
    const digits = [1, 2, 3, 4, 5, 6];
    for (const { sums } of sets("solve").flat()) {
      const answers = digits.flatMap((a) =>
        digits
          .flatMap((b) => digits.map((c) => [a, b, c]))
          .filter((boxes) => practice.check({ sums }, { boxes }).correct),
      );
      expect(answers).toHaveLength(1);
      expect(answers[0]).toEqual(solve({ sums })[0]);
      expect(Math.max(...answers[0])).toBeGreaterThan(3);
    }
  });

  it("comes out the same every time, without repeats", () => {
    expect(sets("solve")).toEqual(sets("solve"));
    for (const set of sets("solve")) expect(new Set(set.map((p) => JSON.stringify(p))).size).toBe(4);
  });

  it("puts the mistake in different places, and marks what a student says about it", () => {
    const found = new Set<number>();
    for (const problem of sets("spot").flat()) {
      const truth = mistakeIn(problem.sums, problem.steps!)!;
      found.add(truth.step);
      expect(problem.reasons).toHaveLength(3);
      expect(problem.reasons).toContain(truth.reason);
      const say = (spotted: Spotted<Reason>) => practice.check(problem, practice.parseResponse({ spotted })!);
      expect(say(truth)).toMatchObject({ correct: true, detail: `Step ${truth.step + 1}: “${REASONS.sum}”` });
      expect(say({ ...truth, step: 0 }).mistake).toBe("picked-a-correct-step");
      expect(say({ ...truth, reason: "range" }).mistake).toBe("misnamed-the-mistake");
    }
    expect([...found].sort()).toEqual([1, 2]);
  });
});

describe("finding answers", () => {
  /** Groups of these numbers that add up to the target. */
  const groups = (numbers: number[], target: number, limit?: number) =>
    findAnswers<number>(
      {
        most: numbers.length,
        choices: (soFar) =>
          numbers.filter((n) => soFar.length === 0 || numbers.indexOf(n) > numbers.indexOf(soFar.at(-1)!)),
        isAnswer: (soFar) => soFar.length > 0 && soFar.reduce((a, b) => a + b, 0) === target,
      },
      limit,
    );

  it("finds none, one, or stops at two", () => {
    expect(groups([1, 2, 4], 8)).toEqual([]);
    expect(groups([1, 2, 4], 5)).toEqual([[1, 4]]);
    expect(groups([1, 2, 3, 4, 5], 5)).toHaveLength(2);
    expect(groups([1, 2, 3, 4, 5], 5, 10)).toEqual([[1, 4], [2, 3], [5]]);
  });

  it("finds a longer answer that starts with a shorter one", () => {
    expect(groups([3, -3, 5, -5], 0, 10)).toEqual([
      [3, -3],
      [3, -3, 5, -5],
      [5, -5],
    ]);
  });

  it("stops as soon as it has two", () => {
    let looked = 0;
    const found = findAnswers<number>({
      most: 30,
      choices: () => (looked++, [0, 1]),
      isAnswer: (soFar) => soFar.length === 30,
    });
    expect(found).toHaveLength(2);
    expect(looked).toBe(30);
  });
});

it("turns down a puzzle that has the wrong number of answers, or doesn't fit its level", () => {
  const make = (found: number[], more = {}) =>
    tryPuzzle({ build: () => "puzzle", solve: () => found, fits: () => true, ...more });
  expect([make([]), make([1]), make([1, 2])]).toEqual([null, "puzzle", null]);
  expect(make([1], { fits: () => false })).toBeNull();
  expect(make([1], { build: () => null })).toBeNull();
  // For a level about whether it can be done.
  expect([make([], { answers: 0 }), make([1], { answers: 0 })]).toEqual(["puzzle", null]);
});

it("offers three reasons, and never a wrong one that's arguably true", () => {
  const rand = streamFor("reasons", 1);
  const first = new Set<string>();
  for (let i = 0; i < 100; i++) {
    const three = threeReasons(rand, "a", ["a", "b", "c", "d", "e"], ["c"])!;
    expect(new Set(three).size).toBe(3);
    expect(three).toContain("a");
    expect(three).not.toContain("c");
    first.add(three[0]);
  }
  expect(first.size).toBe(4);
  expect(threeReasons(rand, "a", ["a", "b", "c"], ["c"])).toBeNull();
});

it("trusts nothing it's sent", () => {
  const limits = { least: 2, most: 3, from: -5, to: 5 };
  expect(wholeNumbers([1, -5], limits)).toEqual([1, -5]);
  const lists = [null, 3, "12", {}, { length: 2 }, [1], [1, 2, 3, 4], [1, 6], [1, 1.5], [1, "2"], [1, NaN], [1, [2]]];
  for (const raw of [...lists, new Array(2)]) expect(wholeNumbers(raw, limits), JSON.stringify(raw)).toBeNull();

  expect(parseSpotted({ step: 1, reason: "sum", extra: 1 }, REASONS)).toEqual({ step: 1, reason: "sum" });
  const answers = [null, 1, "x", [], {}, { step: 1 }, { reason: "sum" }, { step: -1, reason: "sum" }];
  const reasons = [
    { step: 0.5, reason: "sum" },
    { step: 1e9, reason: "sum" },
    { step: 1, reason: "toString" },
  ];
  for (const raw of [...answers, ...reasons]) expect(parseSpotted(raw, REASONS), JSON.stringify(raw)).toBeNull();
});

it("uses the first mode when asked for one that doesn't exist", () => {
  expect(practice.modes!.map((m) => m.id)).toEqual(["solve", "spot"]);
  expect([undefined, "gone", "solve", "spot"].map(puzzleModeOf)).toEqual(["solve", "solve", "solve", "spot"]);
});

describe("moving between squares", () => {
  /*  0 1 2
   *  3 # 5
   *  6 7    */
  const board = { cols: 3, count: 8, skip: (i: number) => i === 4 };
  it("follows the arrows and jumps over blanks", () => {
    const go = (from: number, key: string) => squareAfter(from, `Arrow${key}`, board);
    expect([go(0, "Right"), go(0, "Down"), go(1, "Left"), go(3, "Up")]).toEqual([1, 3, 0, 0]);
    expect([go(3, "Right"), go(5, "Left"), go(1, "Down"), go(7, "Up")]).toEqual([5, 3, 7, 1]);
    // With nothing straight ahead: along the rows like reading, or to the nearest square above or below.
    expect([go(2, "Right"), go(3, "Left"), go(5, "Down")]).toEqual([3, 2, 7]);
    expect([go(0, "Left"), go(0, "Up"), go(7, "Right"), go(7, "Down")]).toEqual([0, 0, 7, 7]);
    expect(squareAfter(0, "Enter", board)).toBe(0);
  });
  it("stops at the edges of a board with no blanks", () => {
    const go = (from: number, key: string) => squareAfter(from, `Arrow${key}`, { cols: 3, count: 9 });
    expect([go(5, "Right"), go(3, "Left"), go(1, "Up"), go(7, "Down")]).toEqual([5, 3, 1, 7]);
  });
  it("can reach every square from any other, wherever the blanks are", () => {
    const keys = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"];
    for (let usable = 1; usable < 2 ** 12; usable++) {
      const board = { cols: 4, count: 12, skip: (i: number) => !(usable & (1 << i)) };
      const all = [...Array(12).keys()].filter((i) => !board.skip(i));
      const reached = (from: number) => {
        const seen = new Set([from]);
        for (const at of seen) for (const key of keys) seen.add(squareAfter(at, key, board));
        return [...seen].sort((a, b) => a - b);
      };
      // Out to the last square and back to the first, so any square leads to any other.
      if (`${reached(all[0])}` !== `${all}` || !reached(all.at(-1)!).includes(all[0])) expect.fail(`stuck: ${all}`);
    }
  });
  it("starts on a square that can be used", () => {
    expect(firstSquare(board)).toBe(0);
    expect(firstSquare({ cols: 2, count: 4, skip: (i) => i < 2 })).toBe(2);
  });
});

it("notices a question that isn't ready to ask", () => {
  const right = { label: "$5$", correct: true, feedback: "Yes!" };
  const wrong = { label: "$6$", correct: false, feedback: "Count again." };
  const ask = { prompt: "What's $2 + 3$?", options: [wrong, right], why: "Two and three more is five." };
  expect(walkProblem(ask)).toBeNull();
  expect(walkProblem({ ...ask, why: "" })).toMatch(/reason/);
  expect(walkProblem({ ...ask, options: [right] })).toMatch(/two answers/);
  expect(walkProblem({ ...ask, options: [right, { ...wrong, correct: true }] })).toMatch(/one right/);
  expect(walkProblem({ ...ask, options: [right, wrong, wrong] })).toMatch(/twice/);
  expect(walkProblem({ ...ask, options: [right, { ...wrong, feedback: "" }] })).toMatch(/words/);
});
