import type { WalkStep } from "../../core/puzzles";
import { LAST, make, show, type Draft, type Fact } from "./logic";

/** Every word this activity puts on screen. Names for things wait for the end of the walk-through. */
export const S = {
  params: {
    level: "Level for new puzzles",
    puzzle: "Puzzle",
    puzzleHint: "Made by “New puzzle”. Leave it empty to start with the questions.",
  },
  levels: {
    "1": "1. Up to 20",
    "2": "2. Not the biggest",
    "3": "3. Up to 99",
    "4": "4. Below zero",
    "5": "5. Products",
  },

  opening: "Which number is two of the others added together?",
  openingHow: "Click that number first, then the two that make it.",
  goOn: "I'm ready for some questions",
  ask: "In each group, one number is two of the others added together. Click it, then the two that make it.",
  askTimes: "In groups 1 to 4, one number is two of the others multiplied. Click it, then the two that make it.",
  lastRule: "The four answers make the last group. Do the same there.",
  lastTimes: "The four answers make the last group. That one adds.",

  group: (g: number) => (g === LAST ? "Last group" : `Group ${g + 1}`),
  used: ["the answer", "makes the answer"],
  away: (n: number, from: number) => `${n} away from ${show(from)}`,
  awayShort: (n: number) => `${n} away`,
  pair: (n: readonly number[], [, a, b]: Fact, times: boolean) => `${show(n[a])} ${times ? "×" : "+"} ${show(n[b])}`,
  note: (
    g: number,
    n: readonly number[],
    f: Fact,
    times: boolean,
    mark: "right" | "wrong" | null,
    still: boolean,
    asking: boolean,
  ) => {
    const said = mark === "right" ? ", right" : mark === "wrong" ? ", not yet" : asking ? ", not checked yet" : "";
    return `${S.group(g)}: ${show(n[f[0]])} from ${S.pair(n, f, times)}${said}${still ? "" : ". Change it"}`;
  },
  /** What's been clicked so far: 14 = 6 + ? */
  soFar: (n: readonly number[], [made, a]: Draft, times: boolean) =>
    `${show(n[made!])} = ${a === null ? "?" : show(n[a])} ${times ? "×" : "+"} ?`,

  yes: (n: readonly number[], f: Fact, times: boolean) => `Yes! ${S.fact(n, f, times)}.`,
  no: (n: readonly number[], [made, a, b]: Fact, times: boolean) =>
    a === b
      ? `There's only one ${show(n[a])}, so it can't be used twice.`
      : `${show(n[a])} ${times ? "×" : "+"} ${show(n[b])} is ${show(make(n[a], n[b], times))}, not ${show(n[made])}.`,
  fact: (n: readonly number[], [made, a, b]: Fact, times: boolean) =>
    `${show(n[a])} ${times ? "×" : "+"} ${show(n[b])} = ${show(n[made])}`,
  bars: (n: readonly number[], f: Fact, times: boolean) =>
    `${show(n[f[1]])} ${times ? "times" : "and"} ${show(n[f[2]])}, end to end, beside ${show(n[f[0]])}`,

  start: "Start with the group you like.",
  gathered: "The four answers came together. Which one is two of the others added together?",
  found: (n: number) => `${n} of 5 groups done.`,
  filled: (n: number) => `${n} of 5 groups filled in. Nothing is checked until you send it.`,
  fix: "Click what has a cross to open it again.",
  restart: "Start over",
  send: "Check my answers",
  fillAll: "Finish every group first.",
  done: (n: number) => `The final answer is ${show(n)}.`,
  newPuzzle: "New puzzle",
  level: "Level",
  backToQuestions: "Go through the questions",
  broken: "This link's puzzle can't be used. Make a new one, or go through the questions.",
  locked: "This link's puzzle can't be used.",
};

/** The first group. Its answer isn't the largest, which is most people's first guess. */
export const OPENING = [12, 3, 14, 9];
/** For looking at distances. */
export const APART = [17, 30, 8, 25];
/** Four groups that are already done. Their answers are 14, 28, 9 and 23. */
export const SOLVED = {
  groups: [
    [20, 3, 14, 11],
    [28, 13, 10, 18],
    [5, 12, 9, 4],
    [17, 9, 23, 6],
  ],
};

/** The questions, each with what's on the board: one group, one with distances from a number, or the last group. */
export const WALK: readonly (WalkStep & { group?: number[]; from?: number })[] = [
  {
    group: OPENING,
    prompt: "Think of any group where every number is more than zero. Which one can never be the answer?",
    options: [
      { label: "The largest", correct: false, feedback: "Take 3, 9 and 12. Which of them is the answer?" },
      { label: "The smallest", correct: true, feedback: "Yes! Nothing smaller is there to make it." },
      { label: "An odd one", correct: false, feedback: "What do 3 and 4 make?" },
    ],
    why: "Adding something more than zero always makes a number bigger. So the answer is bigger than both of the numbers that make it.",
  },
  {
    group: OPENING,
    prompt: "What about the second smallest number, such as 9 here? Can it ever be the answer?",
    options: [
      { label: "Yes, sometimes", correct: false, feedback: "Which two would make it? Both have to be smaller." },
      { label: "Only if it's even", correct: false, feedback: "Even or not, which two numbers would make it?" },
      { label: "No, never", correct: true, feedback: "Yes! It would need two smaller numbers, and there's only one." },
    ],
    why: "So you can cross out two numbers in every group before you add anything.",
  },
  {
    group: APART,
    from: 25,
    prompt: "Under each number is how far it is from 25. What do you notice?",
    options: [
      { label: "8 and 17 are in the group too", correct: true, feedback: "Yes! And 8 + 17 = 25." },
      { label: "All the distances are even", correct: false, feedback: "Look at the distance from 6 to 25." },
      {
        label: "None of the distances is in the group",
        correct: false,
        feedback: "Compare each distance with the numbers above.",
      },
    ],
    why: "25 is 8 away from 17, so 17 and 8 more is 25. Adding and subtracting are the same fact, seen two ways.",
  },
  {
    group: APART,
    from: 30,
    prompt: "Now they show how far each number is from 30. Can 30 be the answer?",
    options: [
      { label: "Yes, it's the largest", correct: false, feedback: "Then which two numbers would make it?" },
      { label: "No", correct: true, feedback: "Yes, it can't! None of its distances is in the group." },
      {
        label: "You'd have to add every pair to know",
        correct: false,
        feedback: "If two numbers made 30, how far from 30 would each of them be?",
      },
    ],
    why: "If two numbers made 30, each one's distance from 30 would be the other one. So four distances are enough to rule it out.",
  },
  {
    prompt: "The four answers come together in one last group. Which number is its answer?",
    options: [
      { label: "28", correct: false, feedback: "14 and 14 make 28, but there's only one 14." },
      { label: "14", correct: false, feedback: "How far is 14 from 9? Is that number in the group?" },
      { label: "23", correct: true, feedback: "Yes! 9 + 14 = 23." },
    ],
    why: "Every puzzle ends like this. One wrong answer can spoil the last group, so if nothing works there, look back.",
  },
];
export const NAMES =
  "Adding and subtracting undo each other, so they're called inverse operations. 8 + 17 = 25 and 25 − 17 = 8 belong to one fact family.";
