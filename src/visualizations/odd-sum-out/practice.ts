import { pick, shuffle, streamFor } from "../../core/math/random";
import { definePractice, drawDistinct, type SkillId } from "../../core/practice";
import { tryPuzzle, wholeNumbers } from "../../core/puzzles";
import {
  factsIn,
  GROUPS,
  isTimes,
  isTrue,
  LAST,
  lastGroup,
  NUMBERS,
  rightGroups,
  show,
  solve,
  type Fact,
  type Sums,
} from "./logic";

/** For each of the five groups, the places of the number that's made and the two that make it. */
export interface SumsResponse {
  facts: Fact[];
}

interface Level {
  from: number;
  to: number;
  /** Where the answer comes in its group. */
  answer?: "largest" | "not largest" | "either";
  /** The ones of the two parts make more than nine: 28 + 35. */
  carry?: true;
  times?: true;
}
const LEVELS: Record<number, Level> = {
  1: { from: 1, to: 20, answer: "largest" },
  2: { from: 1, to: 50, answer: "not largest" },
  3: { from: 1, to: 99, answer: "either", carry: true },
  4: { from: -15, to: 15 },
  5: { from: 2, to: 72, times: true },
};
/** The numbers students know their times tables for. */
const MOST_FACTOR = 12;

const between = (rand: () => number, from: number, to: number) => from + Math.floor(rand() * (to - from + 1));

/** Every pair of different numbers that makes `n`, within the level's limits. */
function pairsFor(n: number, { from, to, times, carry }: Level): [number, number][] {
  const pairs: [number, number][] = [];
  for (let a = from; a <= (times ? MOST_FACTOR : to); a++) {
    const b = times ? n / a : n - a;
    if (carry && (a % 10) + (b % 10) < 10) continue;
    if (a < b && a !== 0 && b !== 0 && a !== n && b !== n && b <= (times ? MOST_FACTOR : to) && Number.isInteger(b))
      pairs.push([a, b]);
  }
  return pairs;
}

/** The fifth group: two numbers, what they add up to, and one more. Each must be possible as an answer itself. */
function lastNumbers(rand: () => number, level: Level): number[] | null {
  const can = (n: number) => n !== 0 && n >= level.from && n <= level.to && pairsFor(n, level).length > 0;
  const [a, b, d] = [0, 0, 0].map(() => between(rand, level.from, level.to));
  const four = [a, b, a + b, d];
  return four.every(can) && new Set(four).size === 4 && factsIn(four).length === 1 ? shuffle(rand, four) : null;
}

/** A group with one fact in it, which makes `answer`. */
function groupFor(rand: () => number, answer: number, level: Level): number[] | null {
  const group = [answer, ...pick(rand, pairsFor(answer, level))];
  while (group.length < NUMBERS) {
    let n = between(rand, level.from, level.answer === "largest" ? answer : level.to);
    if (level.times) {
      // Some could be parts, and some are what two others add up to, so neither size nor adding gives it away.
      const kind = rand();
      if (kind < 0.35) n = between(rand, 2, MOST_FACTOR);
      else if (kind < 0.7)
        n = shuffle(rand, group)
          .slice(0, 2)
          .reduce((x, y) => x + y);
    }
    if (n === 0 || n > level.to || group.includes(n)) return null;
    group.push(n);
  }
  const largest = Math.max(...group) === answer;
  if (level.answer === (largest ? "not largest" : "largest")) return null;
  return factsIn(group, level.times).length === 1 ? shuffle(rand, group) : null;
}

function build(rand: () => number, level: Level): Sums | null {
  const last = lastNumbers(rand, level);
  if (!last) return null;
  const groups: number[][] = [];
  for (const answer of last) {
    let group: number[] | null = null;
    for (let tries = 0; !group && tries < 60; tries++) group = groupFor(rand, answer, level);
    if (!group) return null;
    groups.push(group);
  }
  return { groups, ...(level.times && { times: true }) };
}

/** What makes the last three levels worth having. */
function fits({ groups, times }: Sums, facts: readonly Fact[], level: Level): boolean {
  // Somewhere, adding looks right too.
  if (times) return groups.some((g) => factsIn(g).length > 0);
  if (level.answer === "either") {
    // Some answers are the largest and some aren't, so their size gives nothing away.
    const largest = groups.filter((g, i) => Math.max(...g) === g[facts[i][0]]).length;
    return largest > 0 && largest < GROUPS;
  }
  if (level.from > 0) return true;
  const below = (g: number[]) => g.some((n) => n < 0);
  return groups.every(below) && groups.filter((g, i) => below([g[facts[i][1]], g[facts[i][2]]])).length >= GROUPS / 2;
}

/** Whether leaving off minus signs would make it true: 5 + −3 taken for 8. */
function lostSign(numbers: readonly number[], [made, a, b]: Fact): boolean {
  const both = (n: number) => (n < 0 ? [n, -n] : [n]);
  return both(numbers[made]).some((c) => both(numbers[a]).some((x) => both(numbers[b]).some((y) => x + y === c)));
}

/** A name for what went wrong in a group, if it has one. */
function mistakeIn(numbers: readonly number[], fact: Fact, times: boolean): string | undefined {
  const [made, a, b] = fact;
  if (a === b) return "used-a-number-twice";
  if (times && isTrue(numbers, fact)) return "added-instead-of-multiplying";
  if (!times && lostSign(numbers, fact)) return "lost-a-negative-sign";
  if (isTrue(numbers, [a, made, b], times) || isTrue(numbers, [b, made, a], times)) return "chose-a-part-as-the-sum";
  return undefined;
}

const write = (numbers: readonly number[], [made, a, b]: Fact, times: boolean) =>
  `${show(numbers[made])} = ${show(numbers[a])} ${times ? "×" : "+"} ${show(numbers[b])}`;

const skillsFor = ({ groups, times }: Sums): SkillId[] =>
  times
    ? ["facts.multiply-divide", "facts.add-subtract"]
    : groups.flat().some((n) => n < 0)
      ? ["int.add-subtract"]
      : ["facts.add-subtract"];

export default definePractice<Sums, SumsResponse>({
  skills: ["facts.add-subtract", "int.add-subtract", "facts.multiply-divide"],
  levels: [
    { id: 1, label: "Up to 20" },
    { id: 2, label: "Not the biggest" },
    { id: 3, label: "Up to 99" },
    { id: 4, label: "Below zero" },
    { id: 5, label: "Products" },
  ],
  tries: null,
  mistakes: {
    "chose-a-part-as-the-sum": {
      teacher: "Chose one of the two parts as the answer",
      student: "You have three numbers that belong together. Which one do the other two make?",
    },
    "used-a-number-twice": {
      teacher: "Used one number twice",
      student: "Each number can be used only once in its group.",
    },
    "lost-a-negative-sign": {
      teacher: "Lost a negative sign",
      student: "Watch the negative signs. Adding a negative number goes down.",
    },
    "added-instead-of-multiplying": {
      teacher: "Added when the group hides a product",
      student: "In the first four groups, two of the numbers are multiplied. Only the last group adds.",
    },
  },

  generate({ seed, level, count }) {
    const rand = streamFor(`odd-sum-out-${level}`, seed);
    const rules = LEVELS[level];
    return drawDistinct(count, () =>
      tryPuzzle({ build: () => build(rand, rules), solve, fits: (p, [facts]) => fits(p, facts, rules) }),
    );
  },

  parseResponse(raw) {
    const { facts } = (raw ?? {}) as Record<string, unknown>;
    if (!Array.isArray(facts) || facts.length !== GROUPS + 1) return null;
    const read = [...(facts as unknown[])].map((f) => wholeNumbers(f, { least: 3, most: 3, from: 0, to: NUMBERS - 1 }));
    return read.includes(null) ? null : { facts: read as Fact[] };
  },

  check(puzzle, { facts }) {
    const skills = skillsFor(puzzle);
    const all = [...puzzle.groups, lastGroup(puzzle, facts) as number[]];
    const right = rightGroups(puzzle, facts);
    const found = right.slice(0, GROUPS).filter(Boolean).length;
    const detail = `${found} of ${GROUPS} groups right. Final answer ${show(all[LAST][facts[LAST][0]])}`;
    if (right[LAST]) return { skills, correct: true, detail };
    // A wrong answer spoils the last group too, so that one only counts when the others are right.
    const wrong = found < GROUPS ? right.flatMap((r, g) => (r || g === LAST ? [] : [g])) : [LAST];
    const named = wrong.find((g) => mistakeIn(all[g], facts[g], isTimes(puzzle, g))) ?? wrong[0];
    const mistake = mistakeIn(all[named], facts[named], isTimes(puzzle, named));
    return {
      skills,
      correct: false,
      ...(mistake && { mistake }),
      detail: `${detail}. ${named === LAST ? "Last group" : `Group ${named + 1}`}: ${write(all[named], facts[named], isTimes(puzzle, named))}`,
    };
  },

  // Any answer takes 15 clicks and one to send.
  quick: ({ groups, times }, correct) => (!correct ? 8 : times || groups.flat().some((n) => n < 0 || n > 20) ? 16 : 12),
  describe: ({ groups, times }) =>
    `${times ? "Products" : "Sums"} hidden in ${groups.map((g) => g.map(show).join(", ")).join(" / ")}`,
});
