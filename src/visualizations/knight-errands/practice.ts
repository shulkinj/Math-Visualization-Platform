import { pick, shuffle, streamFor } from "../../core/math/random";
import { definePractice, drawDistinct, evenMix, type SkillId } from "../../core/practice";
import { tryPuzzle, wholeNumbers } from "../../core/puzzles";
import { badStep, colorOf, explore, isJoined, MOST_CIRCLES, movesFrom, SIZES, whyNot, type Errands } from "./logic";

/** The circles in the order they were numbered, or that it can't be done. */
export type ErrandsResponse = { path: number[]; cannot?: undefined } | { cannot: true; path?: undefined };

interface Level {
  size: number;
  circles: number;
  /** Whether the circle that comes last is marked. */
  marked?: boolean;
  /** Dead ends, at least and at most. */
  deadEnds: [number, number];
}
const LEVELS: Record<number, Level> = {
  1: { size: 4, circles: 5, marked: true, deadEnds: [0, 2] },
  2: { size: 5, circles: 7, marked: true, deadEnds: [1, 6] },
  3: { size: 5, circles: 8, deadEnds: [3, Infinity] },
  4: { size: 5, circles: 12, deadEnds: [10, Infinity] },
  5: { size: 5, circles: 8, deadEnds: [0, Infinity] },
};

const inOrder = (squares: readonly number[]) => [...squares].sort((a, b) => a - b);

/** Walks a knight at random, and puts a circle wherever it lands. Null if it gets stuck. */
function walk(rand: () => number, { size, circles, marked }: Level): Errands | null {
  const path = [Math.floor(rand() * size * size)];
  while (path.length <= circles) {
    const next = movesFrom(size, path.at(-1)!).filter((s) => !path.includes(s));
    if (next.length === 0) return null;
    path.push(pick(rand, next));
  }
  const [knight, ...landed] = path;
  return { size, knight, circles: inOrder(landed), ...(marked && { last: landed.at(-1)! }) };
}

/** A puzzle with exactly one route, as hard as its level should be. */
const possible = (rand: () => number, level: Level) =>
  tryPuzzle({
    build: () => walk(rand, level),
    solve: (p) => explore(p).routes,
    fits: (p) => {
      const { deadEnds } = explore(p);
      return deadEnds >= level.deadEnds[0] && deadEnds <= level.deadEnds[1];
    },
  });

/** A puzzle that would work if one circle weren't out of place, for a reason students can find. */
function impossible(rand: () => number, level: Level, why: "colors" | "ends"): Errands | null {
  const works = possible(rand, level);
  if (!works) return null;
  const { size, knight, circles } = works;
  const from = pick(rand, circles);
  // Changing its color upsets the balance of light and dark. Keeping it leaves only the lines to go wrong.
  const free = Array.from({ length: size * size }, (_, s) => s).filter(
    (s) => s !== knight && !circles.includes(s) && (colorOf(size, s) === colorOf(size, from)) === (why === "ends"),
  );
  if (free.length === 0) return null;
  const to = pick(rand, free);
  return tryPuzzle({
    build: (): Errands => ({ size, knight, circles: inOrder(circles.map((c) => (c === from ? to : c))) }),
    solve: (p) => explore(p).routes,
    fits: (p) => whyNot(p) === why && isJoined(p),
    answers: 0,
  });
}

const skills: SkillId[] = ["logic.search"];
/** The same for both, because different words would tell a student whether it can be done. */
const NOT_ALL = "The knight didn't land on every circle. Did it have another choice somewhere?";

export default definePractice<Errands, ErrandsResponse>({
  skills,
  levels: [
    { id: 1, label: "Five circles" },
    { id: 2, label: "Seven circles" },
    { id: 3, label: "Find the end" },
    { id: 4, label: "Twelve circles" },
    { id: 5, label: "Will it work?" },
  ],
  tries: null,
  mistakes: {
    "made-a-move-knights-cannot": {
      teacher: "Made a move that isn't a knight's",
      student: "One of those steps isn't a knight's move.",
    },
    "left-a-circle-behind": { teacher: "Left a circle behind", student: NOT_ALL },
    "ended-on-another-circle": {
      teacher: "Landed on every circle, but ended on the wrong one",
      student: "The circle with the flag has to come last.",
    },
    "said-it-cannot-be-done": {
      teacher: "Said it can't be done when it can",
      student: "There is a way to do this one.",
    },
    "missed-that-it-cannot-be-done": { teacher: "Missed that it can't be done", student: NOT_ALL },
  },

  generate({ seed, level, count }) {
    const rand = streamFor(`knight-errands-${level}`, seed);
    const rules = LEVELS[level];
    if (level !== 5) return drawDistinct(count, () => possible(rand, rules));
    // In a set of six, two can't be done: one for each reason.
    const works = evenMix(rand, [true, true, false], count);
    const reasons = shuffle(rand, ["colors", "ends"] as const);
    return drawDistinct(count, (i) => {
      const reason = reasons[works.slice(0, i).filter((w) => !w).length % 2];
      const puzzle = works[i] ? possible(rand, rules) : impossible(rand, rules, reason);
      return puzzle && { ...puzzle, maybe: true };
    });
  },

  parseResponse(raw) {
    const { path, cannot } = (raw ?? {}) as Record<string, unknown>;
    if (cannot !== undefined) return cannot === true && path === undefined ? { cannot } : null;
    const read = wholeNumbers(path, { most: MOST_CIRCLES, from: 0, to: Math.max(...SIZES) ** 2 - 1 });
    return read && { path: read };
  },

  check(puzzle, { path, cannot }) {
    const works = explore(puzzle).routes.length > 0;
    if (cannot)
      return {
        skills,
        correct: !works,
        ...(works && { mistake: "said-it-cannot-be-done" }),
        detail: "Said it can't be done",
      };
    const { circles, last } = puzzle;
    // The page can't send these.
    if (new Set(path).size !== path.length || path.some((s) => !circles.includes(s))) return { skills, correct: false };
    const detail = `Numbered ${path.length} of ${circles.length} circles`;
    const wrong = (mistake: string, more = "") => ({ skills, correct: false, mistake, detail: detail + more });
    // The page doesn't let a student make one, but anything can be sent.
    const bad = badStep(puzzle, path);
    if (bad >= 0) return wrong("made-a-move-knights-cannot", `. Step ${bad + 1} isn't a knight's move`);
    if (!works) return wrong("missed-that-it-cannot-be-done");
    if (path.length < circles.length) return wrong("left-a-circle-behind");
    if (last !== undefined && path.at(-1) !== last) return wrong("ended-on-another-circle");
    return { skills, correct: true, detail };
  },

  // About a second for each circle, for someone who sees the route at once. Saying it can't be done is one click.
  quick(puzzle, correct) {
    if (!correct) return 3;
    return explore(puzzle).routes.length > 0 ? puzzle.circles.length : 4;
  },
  describe: ({ size, circles, last, maybe }) =>
    `${circles.length} circles on a ${size} by ${size} board${last === undefined ? "" : ", the last one marked"}${maybe ? ": can it be done?" : ""}`,
});
