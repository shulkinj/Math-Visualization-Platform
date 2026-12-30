import { pick, shuffle, streamFor } from "../../core/math/random";
import { definePractice, drawDistinct, evenMix, type Checked, type SkillId } from "../../core/practice";
import {
  checkSpotted,
  parseSpotted,
  puzzleModeOf,
  puzzleModes,
  SPOT_MISTAKES,
  threeReasons,
  type Spotted,
} from "../../core/puzzles";
import {
  argumentFor,
  truthFor,
  type Argument,
  type BoardPuzzle,
  type GrabPuzzle,
  type PairsPuzzle,
  type Puzzle,
  type Telling,
} from "./arguments";
import { ALL_FLAWS, ARGUABLE, FLAW_NAMES, type FlawKind } from "./flaws";
import {
  colorsOf,
  countsIn,
  cover,
  isJoined,
  joinUp,
  luckiest,
  meets,
  onlyOdd,
  squaresOf,
  total,
  touch,
  unluckiest,
  type Goal,
  type Pair,
} from "./logic";
import {
  COLORS,
  goalSays,
  GRAB_STORIES,
  listColors,
  PAIR_STORIES,
  type GrabStoryId,
  type PairStoryId,
} from "./stories";

/** Why it can't be done, as a student might say it. "even" is the reason that settles it, for people and for boards. */
export const WHYS = ["settles", "tried", "counted", "true"] as const;
export type Why = (typeof WHYS)[number];

export type PairsProblem = PairsPuzzle & { whys: Why[] };
export type BoardProblem = BoardPuzzle & { whys: Why[] };
/** A classmate's argument with one bad step. Which one is bad is worked out from the steps, never stored. */
export interface ReviewProblem extends Telling {
  kind: "review";
  about: Puzzle;
  /** The steps, by id: "no", or "no.tried" with a bad reason. */
  lines: string[];
  reasons: FlawKind[];
}
export type DoneProblem = PairsProblem | GrabPuzzle | BoardProblem | ReviewProblem;

export type DoneResponse =
  { pairs: Pair[] } | { cannot: Why } | { grab: number[]; certain: number } | { spotted: Spotted<FlawKind> };

/* ---- making puzzles ---- */

const SHAPES: readonly (readonly [rows: number, cols: number])[] = [
  [4, 4],
  [4, 5],
  [5, 5],
  [4, 6],
  [5, 6],
];
const MOST_LEFT = 24;

function makePairs(rand: () => number, works: boolean): PairsPuzzle | null {
  const people = pick(rand, [5, 6, 7]);
  const joined: Pair[] = [];
  for (let a = 0; a < people; a++) for (let b = a + 1; b < people; b++) if (rand() < 0.5) joined.push([a, b]);
  let wants = countsIn(people, joined);
  if (!works) {
    const at = Math.floor(rand() * people);
    const by = rand() < 0.5 ? 1 : -1;
    wants = wants.map((w, i) => (i === at ? w + by : w));
  }
  const story = pick(rand, Object.keys(PAIR_STORIES) as PairStoryId[]);
  const puzzle = { kind: "pairs" as const, story, wants };
  return pairsFit(puzzle) && (joinUp(wants) !== null) === works ? puzzle : null;
}

/** Someone needs an odd number and nobody needs none, whether or not it works, so neither gives it away. */
const pairsFit = ({ wants }: PairsPuzzle): boolean =>
  wants.length >= 5 &&
  wants.length <= 7 &&
  wants.every((w) => w >= 1 && w < wants.length) &&
  total(wants) <= 26 &&
  wants.some((w) => w % 2 === 1) &&
  Math.max(...wants) >= 3 &&
  (joinUp(wants) !== null || onlyOdd(wants));

function makeBoard(rand: () => number, works: boolean): BoardPuzzle | null {
  const [rows, cols] = pick(rand, SHAPES);
  const cuts = (rows * cols) % 2 ? pick(rand, [1, 3]) : pick(rand, [2, 4]);
  const cut = shuffle(
    rand,
    Array.from({ length: rows * cols }, (_, s) => s),
  )
    .slice(0, cuts)
    .sort((a, b) => a - b);
  const puzzle = { kind: "board" as const, rows, cols, cut };
  return boardFits(puzzle) && (cover(puzzle) !== null) === works ? puzzle : null;
}

/** The colors are the only thing that can stop it. A board with equal colors that still can't be covered isn't fair. */
function boardFits(board: BoardPuzzle): boolean {
  const squares = squaresOf(board);
  const { light, dark } = colorsOf(board);
  if (squares.length % 2 || squares.length > 28 || !isJoined(board)) return false;
  return light !== dark || cover(board) !== null;
}

const GOALS: readonly Goal[] = [{ alike: 2 }, { alike: 3 }, { different: 2 }, { alike: 4 }];

function makeGrab(rand: () => number, goal: Goal): GrabPuzzle | null {
  const colors = pick(rand, [3, 4]);
  const counts = Array.from({ length: colors }, () => 1 + Math.floor(rand() * 7));
  const puzzle = { kind: "grab" as const, story: pick(rand, Object.keys(GRAB_STORIES) as GrabStoryId[]), counts, goal };
  return grabFits(puzzle) ? puzzle : null;
}

function grabFits({ counts, goal }: GrabPuzzle): boolean {
  if (counts.length < 3 || counts.length > COLORS.length || total(counts) > MOST_LEFT || total(counts) < 8)
    return false;
  if (!meets(goal, counts)) return false;
  const top = Math.max(...counts);
  // Two colors tied for the most would make two unluckiest grabs.
  if ("different" in goal) return top >= 3 && counts.filter((n) => n === top).length === 1;
  return counts.every((n) => n >= 1) && top >= goal.alike;
}

/* ---- a classmate's argument ---- */

interface Telltale {
  telling: Telling;
  /** The bad step, or null for one with a wrong number or a missing step. */
  flaw: string | null;
  gap: string | null;
}

/** Every way a classmate's argument about this puzzle can go wrong, one thing at a time. */
function waysWrong(puzzle: Puzzle): Telltale[] {
  const ways: Telltale[] = [];
  const add = (arg: string, said: readonly number[], flaw: string | null = null, gap: string | null = null) =>
    ways.push({ telling: { arg, said }, flaw, gap });
  /** Every bad reason and every step to leave out, with the right numbers. */
  const usual = (arg: string) => {
    const said = truthFor(puzzle, arg);
    const { flaws, gaps } = argumentFor(puzzle, { arg, said });
    for (const f of flaws) if (f.id !== "twice.once") add(arg, said, f.id);
    for (const g of gaps) add(arg, said, null, g);
  };
  if (puzzle.kind === "pairs") {
    const sum = total(puzzle.wants);
    if (sum % 2) {
      usual("no");
      for (const by of [-2, 2]) add("no", [sum + by]);
    } else {
      for (const by of [-1, 1]) add("no", [sum + by]);
      usual("count");
      add("count", [sum, sum], "twice.once");
      for (const by of [-2, 2]) add("count", [sum + by, (sum + by) / 2]);
      for (const by of [-1, 1]) add("count", [sum, sum / 2 + by]);
    }
  } else if (puzzle.kind === "board") {
    const { light, dark } = colorsOf(puzzle);
    if (light !== dark) {
      usual("no");
      usual("squares");
    } else {
      for (const by of [-1, 1]) add("no", [light + by, dark - by]);
      usual("equal");
    }
  } else {
    const { counts, goal } = puzzle;
    usual("sure");
    const most = total(unluckiest(counts, goal));
    if ("alike" in goal) {
      usual("few");
      // Nobody can take more than there are.
      for (const by of [-1, 1]) if (most + by < total(counts)) add("sure", [most + by]);
      const full = counts.length * (goal.alike - 1);
      if (full !== most && full < total(counts)) add("sure", [full], "most.limit");
    } else {
      const second = [...counts].sort((a, b) => b - a)[1];
      add("sure", [second], "add.low");
    }
  }
  return ways.filter(
    ({ telling, flaw }) =>
      // A wrong number can happen to be one that means something else.
      telling.arg !== "sure" || flaw !== null || !argumentFor(puzzle, telling).flaws.some((f) => f.id === "most.limit"),
  );
}

const linesFor = (order: readonly string[], { flaw, gap }: Telltale): string[] =>
  order.filter((id) => id !== gap).map((id) => (flaw?.startsWith(`${id}.`) ? flaw : id));

export const reviewArgument = (problem: ReviewProblem): Argument => argumentFor(problem.about, problem);

/** The bad step and what's wrong with it, worked out from the steps. */
export function flawIn(problem: ReviewProblem): Spotted<FlawKind> {
  const { lines, flaws, counts } = reviewArgument(problem);
  const bad = problem.lines.findIndex((l) => l.includes("."));
  if (bad >= 0) return { step: bad, reason: flaws.find((f) => f.id === problem.lines[bad])!.kind };
  const gap = lines.find((l) => !problem.lines.includes(l.id));
  if (gap)
    return {
      step: problem.lines.findIndex((id) => lines.find((l) => l.id === id)!.needs.includes(gap.id)),
      reason: "skipped",
    };
  return { step: problem.lines.indexOf(counts!.id), reason: "miscounted" };
}

export interface Explained {
  why: string;
  /** What would make it right. */
  fix: string;
}
/** Why the bad step is bad, and what would fix it. */
export function explain(problem: ReviewProblem): Explained {
  const { step, reason } = flawIn(problem);
  const { lines, flaws, counts } = reviewArgument(problem);
  if (reason === "skipped") {
    const gap = lines.find((l) => !problem.lines.includes(l.id))!;
    return {
      why: `It uses something that no step has shown: “${gap.says}”`,
      fix: "Put that step in before this one, and the argument works.",
    };
  }
  if (reason === "miscounted" && !problem.lines[step].includes(".")) {
    const works = problem.about.kind === "pairs" ? total(problem.about.wants) % 2 === 0 : true;
    const fix =
      problem.arg === "no"
        ? works
          ? "So the rest of the argument doesn't work. This one can be done."
          : "That total is odd too, so it still can't be done."
        : "With the right number, the rest of the argument works.";
    return { why: counts!.why, fix };
  }
  const flaw = flaws.find((f) => f.id === problem.lines[step])!;
  const right = lines.find((l) => flaw.id.startsWith(`${l.id}.`))!;
  return { why: flaw.why, fix: flaw.fix ?? `A reason that works: “${right.because}”` };
}

function makeReview(rand: () => number, puzzle: Puzzle, kind: FlawKind): ReviewProblem | null {
  const ways = waysWrong(puzzle).filter(({ telling, flaw, gap }) => {
    const found = argumentFor(puzzle, telling).flaws.find((f) => f.id === flaw)?.kind;
    return (found ?? (gap ? "skipped" : "miscounted")) === kind;
  });
  if (!ways.length) return null;
  const way = pick(rand, ways);
  const { orders, kinds } = argumentFor(puzzle, way.telling);
  const reasons = threeReasons(rand, kind, kinds, ARGUABLE[kind]);
  const { arg, said } = way.telling;
  return reasons && { kind: "review", about: puzzle, arg, said, lines: linesFor(pick(rand, orders), way), reasons };
}

/* ---- checking ---- */

/** What a level's puzzles are about. A puzzle that works is solved by looking for a way, not by showing there's none. */
const skillsFor = (problem: DoneProblem): SkillId[] => {
  const about = problem.kind === "review" ? problem.about.kind : problem.kind;
  const own: SkillId = about === "pairs" ? "logic.pairs" : about === "grab" ? "logic.worst-case" : "logic.coloring";
  if (problem.kind === "review") return [own, "proof.find-flaw"];
  return problem.kind !== "grab" && worksOut(problem) ? ["logic.search"] : [own];
};
export const worksOut = (p: PairsPuzzle | BoardPuzzle): boolean =>
  (p.kind === "pairs" ? joinUp(p.wants) : cover(p)) !== null;

type Marked = Omit<Checked, "skills">;

function checkPairs(problem: PairsProblem | BoardProblem, pairs: readonly Pair[]): Marked {
  const board = problem.kind === "board";
  const things = board ? squaresOf(problem) : problem.wants.map((_, i) => i);
  // The page can't send these.
  const keys = pairs.map(([a, b]) => `${Math.min(a, b)}-${Math.max(a, b)}`);
  if (new Set(keys).size !== keys.length || pairs.some(([a, b]) => a === b)) return { correct: false };
  if (pairs.flat().some((x) => !things.includes(x))) return { correct: false };
  if (board && pairs.some(([a, b]) => !touch(problem.cols, a, b))) return { correct: false };
  const wants = board ? things.map(() => 1) : problem.wants;
  const has = things.map((x) => pairs.filter((p) => p.includes(x)).length);
  if (board && has.some((n) => n > 1)) return { correct: false };
  const right = has.filter((n, i) => n === wants[i]).length;
  const detail = board
    ? `Covered ${right} of ${things.length} squares`
    : `${right} of ${things.length} had the right number`;
  if (right === things.length) return { correct: true, detail };
  return { correct: false, detail, mistake: worksOut(problem) ? "not-finished" : "missed-that-it-cannot-be-done" };
}

function checkCannot(problem: PairsProblem | BoardProblem, why: Why): Marked {
  const detail = `Said it can't be done: “${whySays(problem, why)}”`;
  // Said of a puzzle that works too, because it's the same bad reason either way.
  if (why === "tried") return { correct: false, detail, mistake: "tried-a-lot" };
  if (worksOut(problem)) return { correct: false, detail, mistake: "said-it-cannot-be-done" };
  if (why === "settles") return { correct: true, detail };
  return {
    correct: false,
    detail,
    mistake: why === "counted" && problem.kind === "board" ? "counted-squares-not-colors" : "true-but-not-enough",
  };
}

function checkGrab({ counts, goal }: GrabPuzzle, grab: readonly number[], certain: number): Marked {
  if (grab.length !== counts.length || grab.some((n, i) => n > counts[i])) return { correct: false };
  const most = total(unluckiest(counts, goal));
  const size = total(grab);
  const detail = `Unluckiest grab: ${listColors(grab)}. Certain with ${certain}`;
  const wrong = (mistake: string): Marked => ({ correct: false, detail, mistake });
  if (certain === luckiest(goal)) return wrong("planned-for-good-luck");
  if (meets(goal, grab)) return wrong("grab-already-has-it");
  if (size < most) return wrong("grab-could-be-bigger");
  if (certain === size) return wrong("forgot-one-more");
  return certain === most + 1 ? { correct: true, detail } : wrong("number-doesnt-follow");
}

/** The reasons a student can give. "settles" is false when the puzzle works. "counted" is always false for a board. */
export function whySays(problem: PairsPuzzle | BoardPuzzle, why: Why): string {
  if (why === "tried") return "I tried many ways, and none of them worked.";
  if (problem.kind === "board") {
    if (why === "settles")
      return "Each domino covers one light and one dark square, and there aren't equal numbers of them.";
    if (why === "counted") return "There's the wrong number of squares for dominoes.";
    return "Some squares touch only one or two others.";
  }
  const { story, wants } = problem;
  const w = PAIR_STORIES[story];
  const most = Math.max(...wants);
  const who = w.names[wants.indexOf(most)];
  if (why === "settles") return `Each ${w.one} adds 2 to the total, and the total is odd.`;
  if (why === "counted") return `Some ${w.all} need an odd number of ${w.many}.`;
  return `${who} needs ${most} ${w.many}, and nobody needs more.`.replace(
    "nobody",
    w.each === "person" || w.each === "player" ? "nobody" : `no ${w.each}`,
  );
}

/** The numbers to choose from for being certain. They come from the mistakes, so none stands out. */
export function choicesFor({ counts, goal }: GrabPuzzle): number[] {
  const most = total(unluckiest(counts, goal));
  const all = total(counts);
  const wanted = [
    most + 1,
    most,
    luckiest(goal),
    counts.length + 1,
    most + 2,
    all,
    most - 1,
    counts.length,
    most + 3,
    2,
    3,
    4,
    5,
    6,
  ];
  const fine = wanted.filter((n, i) => n >= 2 && n <= all && wanted.indexOf(n) === i);
  return fine.slice(0, 6).sort((a, b) => a - b);
}

/** The same whether or not it can be done, or the words would give it away. */
const UNFINISHED = "It isn't finished yet. Is there another way to try, or a reason that no way works?";

export default definePractice<DoneProblem, DoneResponse>({
  skills: ["logic.search", "logic.pairs", "logic.worst-case", "logic.coloring", "proof.find-flaw"],
  levels: [
    { id: 1, label: "Pair them up" },
    { id: 2, label: "The unluckiest grab" },
    { id: 3, label: "Color it" },
  ],
  modes: puzzleModes({
    solve:
      "Find a way to do it, or say it can't be done and choose the reason that settles it. At level 2, work out how many it takes to be certain.",
    spot: "Read a classmate's argument with one bad step. Find that step, and say what's wrong with it.",
  }),
  tries: null,
  mistakes: {
    "tried-a-lot": {
      teacher: "Said it's impossible after trying a lot",
      student: "Trying many ways can't show that every way fails. You could have missed one.",
    },
    "true-but-not-enough": {
      teacher: "Chose a true fact that doesn't settle it",
      student: "That's true, but other puzzles like that can be done. What rules out every way?",
    },
    "counted-squares-not-colors": {
      teacher: "Counted the squares but not the colors",
      student: "There's an even number of squares, so dominoes could fit that many. What else could you count?",
    },
    "said-it-cannot-be-done": {
      teacher: "Said it can't be done when it can",
      student: "There is a way to do this one. Check the numbers in that reason.",
    },
    "missed-that-it-cannot-be-done": { teacher: "Missed that it can't be done", student: UNFINISHED },
    "not-finished": { teacher: "Sent a way that isn't finished", student: UNFINISHED },
    "planned-for-good-luck": {
      teacher: "Planned for a lucky grab, not the unluckiest",
      student: "That's enough with good luck. How many do you need with the worst luck?",
    },
    "grab-already-has-it": {
      teacher: "Chose an unluckiest grab that already has what's wanted",
      student: "The grab you built already has what's wanted. An unlucky one wouldn't.",
    },
    "grab-could-be-bigger": {
      teacher: "Chose a grab that could be unluckier",
      student: "The grab you built could be unluckier. Can you add one more and still not have what's wanted?",
    },
    "forgot-one-more": {
      teacher: "Forgot to add 1 to the unluckiest grab",
      student: "With that many, you could still have the unlucky grab you built. How many do you need?",
    },
    "number-doesnt-follow": {
      teacher: "Built the unluckiest grab, but chose a number that doesn't follow from it",
      student: "You built the unluckiest grab. What's the smallest number that is more than that?",
    },
    ...SPOT_MISTAKES,
    "picked-a-correct-step": {
      ...SPOT_MISTAKES["picked-a-correct-step"],
      student: "That step is fine: it follows from what comes before it. Look for one that doesn't.",
    },
  },

  generate({ seed, level, count, mode: asked }) {
    const mode = puzzleModeOf(asked);
    const rand = streamFor(`can-it-be-done-${mode}-${level}`, seed);
    if (mode === "spot") {
      const kinds = evenMix(rand, level === 2 ? ALL_FLAWS : ALL_FLAWS.filter((f) => f !== "lucky"), count);
      return drawDistinct(count, (i) => {
        // Some mistakes only fit puzzles that work, or ones that don't, so any puzzle can come up.
        const puzzle =
          level === 2 ? makeGrab(rand, pick(rand, GOALS)) : (level === 1 ? makePairs : makeBoard)(rand, rand() < 0.5);
        return puzzle && makeReview(rand, puzzle, kinds[i]);
      });
    }
    const works = evenMix(rand, [true, false], count);
    const goals = evenMix(rand, GOALS, count);
    return drawDistinct(count, (i): DoneProblem | null => {
      if (level === 2) return makeGrab(rand, goals[i]);
      const puzzle = (level === 3 ? makeBoard : makePairs)(rand, works[i]);
      return puzzle && { ...puzzle, whys: shuffle(rand, WHYS) };
    });
  },

  parseResponse(raw) {
    const { pairs, cannot, grab, certain, spotted } = (raw ?? {}) as Record<string, unknown>;
    // Exactly one kind of answer.
    if ([pairs, cannot, grab, spotted].filter((x) => x !== undefined).length !== 1) return null;
    const whole = (n: unknown, most: number): n is number =>
      Number.isInteger(n) && (n as number) >= 0 && (n as number) <= most;
    if (spotted !== undefined) {
      const read = parseSpotted(spotted, FLAW_NAMES);
      return read && { spotted: read };
    }
    if (cannot !== undefined) return isWhy(cannot) ? { cannot } : null;
    if (grab !== undefined) {
      const fine =
        Array.isArray(grab) && grab.length > 0 && grab.length <= COLORS.length && grab.every((n) => whole(n, 40));
      return fine && whole(certain, 200) ? { grab, certain } : null;
    }
    const fine =
      Array.isArray(pairs) &&
      pairs.length <= 30 &&
      pairs.every((p) => Array.isArray(p) && p.length === 2 && p.every((x) => whole(x, 63)));
    return fine ? { pairs: pairs as Pair[] } : null;
  },

  check(problem, response) {
    const skills = skillsFor(problem);
    let marked: Marked = { correct: false };
    if (problem.kind === "review") {
      if ("spotted" in response && response.spotted.step < problem.lines.length)
        marked = checkSpotted(response.spotted, flawIn(problem), FLAW_NAMES);
    } else if (problem.kind === "grab") {
      if ("grab" in response) marked = checkGrab(problem, response.grab, response.certain);
    } else if ("pairs" in response) marked = checkPairs(problem, response.pairs);
    else if ("cannot" in response) marked = checkCannot(problem, response.cannot);
    return { ...marked, skills };
  },

  // A click or two for each pair, for someone who sees them all at once. Everything else is mostly reading.
  quick(problem, correct) {
    if (problem.kind === "review") return correct ? 8 : 4;
    if (!correct) return 3;
    if (problem.kind === "grab") return 6;
    return worksOut(problem)
      ? problem.kind === "pairs"
        ? total(problem.wants) / 2
        : squaresOf(problem).length / 2
      : 5;
  },

  describe(problem) {
    if (problem.kind === "review")
      return `A classmate's argument: ${reviewArgument(problem).claim} (${inShort(problem.about)})`;
    return inShort(problem);
  },
});

function inShort(p: Puzzle): string {
  if (p.kind === "pairs")
    return `${p.wants.length} ${PAIR_STORIES[p.story].all} who need ${p.wants.join(", ")} ${PAIR_STORIES[p.story].many}`.replace(
      p.story === "roads" || p.story === "cables" ? " who " : "\0",
      " that ",
    );
  if (p.kind === "grab")
    return `How many ${GRAB_STORIES[p.story].many} for ${goalSays(p.goal)}, from ${listColors(p.counts)}`;
  const { light, dark } = colorsOf(p);
  return `Dominoes on a ${p.rows} by ${p.cols} board with ${p.cut.length} cut away (${light} light, ${dark} dark)`;
}

/* ---- share links ---- */

const isWhy = (x: unknown): x is Why => WHYS.some((w) => w === x);
const isList = (x: unknown): x is unknown[] => Array.isArray(x);
const numbersIn = (x: unknown, most: number, max: number): number[] | null =>
  isList(x) && x.length <= most && x.every((n) => Number.isInteger(n) && (n as number) >= 0 && (n as number) <= max)
    ? (x as number[])
    : null;

function readPuzzle(raw: Record<string, unknown>): Puzzle | null {
  const { kind } = raw;
  const story = String(raw.story);
  if (kind === "pairs") {
    const wants = numbersIn(raw.wants, 7, 6);
    if (!wants || !Object.hasOwn(PAIR_STORIES, story)) return null;
    const puzzle = { kind, story: story as PairStoryId, wants } as const;
    return pairsFit(puzzle) ? puzzle : null;
  }
  if (kind === "grab") {
    const counts = numbersIn(raw.counts, COLORS.length, 7);
    const goal = GOALS.find((g) => JSON.stringify(g) === JSON.stringify(raw.goal));
    if (!counts || !goal || !Object.hasOwn(GRAB_STORIES, story)) return null;
    const puzzle = { kind, story: story as GrabStoryId, counts, goal } as const;
    return grabFits(puzzle) ? puzzle : null;
  }
  if (kind !== "board") return null;
  const shape = SHAPES.find(([r, c]) => r === raw.rows && c === raw.cols);
  const cut = shape && numbersIn(raw.cut, 4, shape[0] * shape[1] - 1);
  if (!shape || !cut || cut.some((s, i) => i > 0 && s <= cut[i - 1])) return null;
  const puzzle = { kind, rows: shape[0], cols: shape[1], cut } as const;
  return boardFits(puzzle) ? puzzle : null;
}

export const writeProblem = (problem: DoneProblem): string => JSON.stringify(problem);

/** Reads the problem in a share link, which anyone can edit. Null unless it's one this activity could have made. */
export function readProblem(text: string): DoneProblem | null {
  let raw: Record<string, unknown>;
  try {
    raw = (JSON.parse(text) ?? {}) as Record<string, unknown>;
  } catch {
    return null;
  }
  if (raw.kind !== "review") {
    const puzzle = readPuzzle(raw);
    if (!puzzle || puzzle.kind === "grab") return puzzle;
    const { whys } = raw;
    const fine = isList(whys) && whys.length === WHYS.length && WHYS.every((w) => whys.includes(w));
    return fine ? { ...puzzle, whys: whys as Why[] } : null;
  }
  const about = readPuzzle((raw.about ?? {}) as Record<string, unknown>);
  if (!about) return null;
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  const way = waysWrong(about).find(
    (w) =>
      w.telling.arg === raw.arg &&
      same(w.telling.said, raw.said) &&
      argumentFor(about, w.telling).orders.some((o) => same(linesFor(o, w), raw.lines)),
  );
  const { reasons } = raw;
  if (!way || !isList(reasons) || reasons.length !== 3 || new Set(reasons).size !== 3) return null;
  const { arg, said } = way.telling;
  const problem: ReviewProblem = {
    kind: "review",
    about,
    arg,
    said,
    lines: raw.lines as string[],
    reasons: reasons as FlawKind[],
  };
  const { reason } = flawIn(problem);
  const { kinds } = reviewArgument(problem);
  const fine = reasons.every(
    (r) => r === reason || (kinds.includes(r as FlawKind) && !ARGUABLE[reason].includes(r as FlawKind)),
  );
  return fine && reasons.includes(reason) ? problem : null;
}
