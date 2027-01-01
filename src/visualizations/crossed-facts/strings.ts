import type { WalkStep } from "../../core/puzzles";
import type { Lengths } from "./Bars";
import { work, type Crossing, type Sign, type Statement } from "./logic";
import { nameOf, show, side } from "./write";

/** Every word this activity puts on screen. Names for things wait for the end of the walk-through. */
export const S = {
  params: {
    level: "Level for new puzzles",
    puzzle: "Puzzle",
    puzzleHint: "Made by “New puzzle”. Leave it empty to start with the questions.",
  },
  levels: {
    "1": "1. All three showing",
    "2": "2. Find the third",
    "3": "3. Fewer clues",
    "4": "4. Times and divide",
    "5": "5. Below zero",
  },

  opening: "How many true things can you write about this bar?",
  openingHow: "Drag the lengths into the empty boxes, or click them. The bars show whether it's true.",
  goOn: "I'm ready for some questions",
  ask: "The same three numbers make all four facts. Fill in every empty square.",
  rule: "Use exactly three different numbers, and write each fact only once. Read across, and down.",

  split: (a: number | "?", b: number, total: number | "?") => {
    const say = (n: number | "?") => (n === "?" ? "a covered length" : String(n));
    return `A bar of ${say(total)}, split into ${say(a)} and ${say(b)}`;
  },
  lengths: "Lengths",
  sign: "Sign",
  slot: (i: number, n: number | null) => `${["First", "Second", "Last"][i]} box: ${n ?? "empty"}`,
  isTrue: (text: string) => `${text} is true.`,
  isFalse: (left: number, sign: Sign, right: number, answer: number) =>
    `${side(left, sign, right)} is ${show(work(left, sign, right))}, not ${show(answer)}.`,
  found: "True so far:",

  board: "The puzzle",
  tray: "Numbers",
  empty: "empty",
  square: (row: number, column: number) => `Row ${row + 1}, column ${column + 1}`,
  fact: (grid: Crossing, s: Statement, text: string, mark: "right" | "wrong" | null) =>
    `${nameOf(grid, s)}: ${text}${mark ? `, ${mark === "right" ? "right" : "not yet"}` : ""}`,
  filled: (n: number, of: number) => `${n} of ${of} empty squares filled.`,
  twice: (text: string) => `${text} is there twice. Each fact has to be a different one.`,
  tooMany: "Each fact is true, but there are more than three different numbers.",

  restart: "Start over",
  send: "Check my numbers",
  fillAll: "Put a number in every square first.",
  done: (a: number, b: number, total: number) => `All four facts use ${show(a)}, ${show(b)} and ${show(total)}.`,
  newPuzzle: "New puzzle",
  level: "Level",
  backToQuestions: "Go through the questions",
  broken: "This link's puzzle can't be used. Make a new one, or go through the questions.",
  locked: "This link's puzzle can't be used.",
};

export const OPENING: Lengths = { parts: [5, 7], total: 12 };
/** For covering one length at a time. */
export const COVERED: Lengths = { parts: [9, 6], total: 15 };
export const CROSSED: Crossing = {
  cols: 3,
  statements: [
    { at: 0, sign: "-" },
    { at: 3, sign: "-" },
    { at: 1, down: true, sign: "+" },
    { at: 2, down: true, sign: "+" },
  ],
  given: [null, 8, 6, null, null, null, null, null],
  tray: [2, 6, 8, 13, 14],
};
export const CROSSED_ANSWER = [14, 14, 6, 8, 14, 14];

/** The questions, each with what's beside it: the lengths, a bar with one covered, or a puzzle. */
export const WALK: readonly (WalkStep & { cover?: "part" | "total"; puzzle?: Crossing; start?: number[] })[] = [
  {
    prompt: "Use 5, 7 and 12, each once. How many true statements can you make with the boxes?",
    options: [
      { label: "Two", correct: false, feedback: "Those might be the two with +. What can you take away from 12?" },
      { label: "Four", correct: true, feedback: "Yes! Two with + and two with −." },
      { label: "Six", correct: false, feedback: "Can you find six? Try starting with 5 and taking something away." },
    ],
    why: "The parts can be added in either order: 5 + 7 = 12 and 7 + 5 = 12. And either part can be taken off the total: 12 − 5 = 7 and 12 − 7 = 5.",
  },
  {
    cover: "part",
    prompt: "Now one part is covered. The whole bar is 15, and the other part is 6. How do you find it?",
    options: [
      { label: "15 + 6", correct: false, feedback: "That's longer than the whole bar. Can a part be that long?" },
      { label: "15 − 6", correct: true, feedback: "Yes! Take 6 off, and 9 is left." },
      { label: "6 − 15", correct: false, feedback: "Which length do you start with, and which do you take off it?" },
    ],
    why: "The total is both parts together. Take away the part you know, and what's left is the other part.",
  },
  {
    cover: "total",
    prompt: "This time the whole bar is covered. Its parts are 9 and 6. How do you find it?",
    options: [
      {
        label: "9 − 6",
        correct: false,
        feedback: "That's shorter than 9. Can the whole be shorter than one of its parts?",
      },
      {
        label: "You can't tell",
        correct: false,
        feedback: "Look at the two parts, end to end. Where does the whole bar stop?",
      },
      { label: "9 + 6", correct: true, feedback: "Yes! Together they make 15." },
    ],
    why: "So any two of the three numbers give you the third. First ask which one is missing: a part, or the total?",
  },
  {
    puzzle: CROSSED,
    prompt: "Here four facts cross, and they share squares. What has to be true of a number in a shared square?",
    options: [
      { label: "It works both across and down", correct: true, feedback: "Yes! It's part of two facts at once." },
      {
        label: "It's the largest of the three",
        correct: false,
        feedback: "Look at the 8 in the top row. It's shared. Is it the largest?",
      },
      {
        label: "It only has to work across",
        correct: false,
        feedback: "Read the second column down. Which number does it start with?",
      },
    ],
    why: "The 8 is in 14 − 8 = 6 across, and in 8 + 6 = 14 down. So each square you fill in helps with another fact.",
  },
  {
    puzzle: CROSSED,
    start: CROSSED_ANSWER,
    prompt: "Here it is finished. All the numbers are more than zero. Where can the largest one go?",
    options: [
      { label: "Always at the end", correct: false, feedback: "Look at the top row. Where is 14?" },
      {
        label: "Anywhere, if you choose the right sign",
        correct: false,
        feedback: "Try 8 + 14 or 8 − 14. Do you get 6 with either?",
      },
      {
        label: "First when you subtract, and alone when you add",
        correct: true,
        feedback: "Yes! Look at every 14.",
      },
    ],
    why: "The largest number is the total. When you add, the parts are together and the total is alone. When you subtract, you start with the total. So the signs tell you where it goes before you know any numbers.",
  },
];
export const NAMES =
  "The four facts are called a fact family. Adding and subtracting undo each other, so they're called inverse operations. Multiplying and dividing do the same.";
