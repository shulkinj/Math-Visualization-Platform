import type { WalkStep } from "../../core/puzzles";
import { sidesOf, type Draft, type Grid, type Line, type Side } from "./logic";
import { lineName, show, write } from "./write";

const amount = (side: Side) =>
  side.signs.length === 0
    ? show(side.amount)
    : `${write(side.numbers, side.signs)}, which is ${Number.isInteger(side.amount) ? show(side.amount) : "not a whole number"}`;

/** Every word this activity puts on screen. Names for things wait for the end of the walk-through. */
export const S = {
  params: {
    level: "Level for new puzzles",
    puzzle: "Puzzle",
    puzzleHint: "Made by “New puzzle”. Leave it empty to start with the questions.",
  },
  levels: {
    "1": "1. Up to 20",
    "2": "2. Up to 100",
    "3": "3. Nine circles",
    "4": "4. Times and divide",
    "5": "5. Below zero",
  },

  opening: "Can = come first?",
  openingHow: "Choose a circle, then a sign for it. Make the scale balance.",
  goOn: "I'm ready for some questions",
  ask: "Fill every circle with a sign, so that every line is true. Read rows across, and columns down.",
  rule: "Each line has exactly one =, and it can go anywhere.",

  board: "The puzzle",
  tray: "Signs",
  empty: "empty",
  lineCircle: (i: number) => `Circle ${i + 1}`,
  circle: (row: number, column: number) => `Row ${row + 1}, column ${column + 1}`,
  line: (line: Line, text: string, mark: "right" | "wrong" | null) =>
    `${lineName(line)}: ${text}${mark ? `, ${mark === "right" ? "right" : "not yet"}` : ""}`,
  filled: (n: number, of: number) => `${n} of ${of} circles filled.`,
  next: (row: number, column: number) => `The next sign goes in row ${row + 1}, column ${column + 1}.`,

  makes: (n: string) => `makes ${n}`,
  scale: (sides: [Side, Side] | null) => {
    if (!sides) return "A balance scale with nothing on it";
    const [left, right] = sides;
    const how =
      left.amount === right.amount
        ? "It balances"
        : `The ${left.amount > right.amount ? "left" : "right"} side is heavier`;
    return `A balance scale. Left: ${amount(left)}. Right: ${amount(right)}. ${how}.`;
  },
  /** What's wrong with a line that's full, or that it's true. */
  judge: (numbers: readonly number[], signs: Draft) => {
    const sides = sidesOf(numbers, signs);
    if (!sides)
      return signs.includes("=")
        ? "There are two = signs. Use just one, so there are two sides to compare."
        : "There's no = sign yet. It says where one side ends and the other starts.";
    const [left, right] = sides;
    const text = write(numbers, signs);
    return left.amount === right.amount
      ? `${text} is true.`
      : `${text} isn't true. One side is ${amount(left)}. The other is ${amount(right)}.`;
  },
  found: "Found so far:",

  restart: "Start over",
  send: "Check my signs",
  fillAll: "Put a sign in every circle first.",
  done: "Every row and every column is true.",
  newPuzzle: "New puzzle",
  level: "Level",
  backToQuestions: "Go through the questions",
  broken: "This link's puzzle can't be used. Make a new one, or go through the questions.",
  locked: "This link's puzzle can't be used.",
};

export const OPENING = [2, 6, 4];
export const TWO_WAYS = [9, 5, 4];
/** The rows have two answers each, and the columns only one. */
export const CROSSED: Grid = {
  rows: [
    [11, 4, 7],
    [12, 5, 7],
  ],
  columns: [
    [3, 9, 6],
    [2, 6, 8],
  ],
};
export const CROSSED_ANSWER = "=+-=";
export const NINE: Grid = {
  rows: [
    [4, 11, 5, 2],
    [10, 3, 2, 11],
    [5, 4, 15, 6],
  ],
  columns: [
    [14, 9, 3, 2],
    [12, 2, 1, 9],
    [10, 8, 16, 14],
  ],
};

/** The questions, each with what's beside it to try: one line on the scale, or a puzzle. */
export const WALK: readonly (WalkStep & { line?: number[]; puzzle?: Grid; start?: string })[] = [
  {
    line: OPENING,
    start: "=-",
    prompt: "In 2 = 6 − 4, what does = tell you?",
    options: [
      { label: "The answer comes next", correct: false, feedback: "6 comes next. Is 6 the answer to anything here?" },
      { label: "Both sides are the same amount", correct: true, feedback: "Yes! There's 2 on each side." },
      {
        label: "Something is the wrong way around",
        correct: false,
        feedback: "Does the scale balance? What if you swapped its two sides?",
      },
    ],
    why: "A scale balances whichever side you put things on. So 2 = 6 − 4 is as true as 6 − 4 = 2, and = can come first.",
  },
  {
    line: TWO_WAYS,
    prompt: "Try 9, 5 and 4. Both 9 = 5 + 4 and 9 − 5 = 4 work. How can both be right?",
    options: [
      { label: "One of them must be a mistake", correct: false, feedback: "Try each one. Does the scale balance?" },
      {
        label: "Any signs work with these numbers",
        correct: false,
        feedback: "Try 9 + 5 = 4. Does the scale balance?",
      },
      {
        label: "They say the same thing in two ways",
        correct: true,
        feedback: "Yes! Each one can be turned into the other.",
      },
    ],
    why: "Start with 9 = 5 + 4 on the scale and take 5 off both sides. It still balances, and it says 9 − 5 = 4.",
  },
  {
    puzzle: CROSSED,
    prompt: "Now four lines cross, and they share their circles. Where is a good place to start?",
    options: [
      {
        label: "The top row: 11, 4, 7",
        correct: false,
        feedback: "How many ways can you fill it? Which would you choose?",
      },
      { label: "The first column: 3, 9, 6", correct: true, feedback: "Yes! Only 3 = 9 − 6 works there." },
      {
        label: "Anywhere, it doesn't matter",
        correct: false,
        feedback: "Try the top row. Does it have only one answer?",
      },
    ],
    why: "The first column puts = in the top row's first circle, so the top row must be 11 = 4 + 7. A line with only one answer unlocks the lines that cross it.",
  },
  {
    puzzle: CROSSED,
    start: CROSSED_ANSWER,
    prompt: "Here it is finished. With four circles, the two = signs are always on a diagonal. Why?",
    options: [
      {
        label: "The numbers happened to work out that way",
        correct: false,
        feedback: "It's true whatever the numbers are. What does each line need?",
      },
      {
        label: "Side by side, they'd both be in one line",
        correct: true,
        feedback: "Yes! That line would have two, and the one beside it none.",
      },
      {
        label: "= always goes in the top left circle",
        correct: false,
        feedback: "It could go in the top right. Where would the other one have to be?",
      },
    ],
    why: "Every row needs exactly one =, and so does every column. Once one = is in, the other can't be in its row or its column, and only the opposite corner is left.",
  },
  {
    puzzle: NINE,
    prompt: "What does that mean for nine circles? How many = signs are there?",
    options: [
      {
        label: "Three, in different rows and columns",
        correct: true,
        feedback: "Yes! One for each row and one for each column.",
      },
      {
        label: "Three, always on a diagonal",
        correct: false,
        feedback: "Put one in the middle of the top row. Can you place the others?",
      },
      {
        label: "It depends on the numbers",
        correct: false,
        feedback: "How many does each row need? How many rows are there?",
      },
    ],
    why: "The top row has 3 places for its =. That leaves 2 places in the next row, and then 1. So there are 3 × 2 × 1 = 6 ways to place them, and only two of those are diagonals.",
  },
];
export const NAMES =
  "A line with an = sign is called an equation. Doing the same thing to both sides keeps it true, and that's how equations get solved.";
