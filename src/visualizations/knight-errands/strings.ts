import type { WalkStep } from "../../core/puzzles";
import { colorsIn, colorsNeeded, colOf, colorOf, LIGHT, rowOf, whyNot, type Errands } from "./logic";

/** Every word this activity puts on screen. Names for things wait for the end of the walk-through. */
export const S = {
  params: {
    level: "Level for new puzzles",
    puzzle: "Puzzle",
    puzzleHint: "Made by “New puzzle”. Leave it empty to start with the questions.",
    lines: "Draw lines between squares one move apart",
  },
  levels: {
    "1": "1. Five circles",
    "2": "2. Seven circles",
    "3": "3. Find the end",
    "4": "4. Twelve circles",
    "5": "5. Will it work?",
  },

  opening: "Can the knight land on all five circles?",
  openingHow:
    "It moves two squares one way, then one square to the side. It can land on each circle once, and nowhere else.",
  goOn: "I'm ready for some questions",
  question: (n: number) => `Can the knight land on all ${n} circles?`,
  rule: "Each circle once, and nowhere else.",
  flag: "The circle with the flag comes last.",
  start: "Click the circle it should land on first.",
  going: (n: number, of: number) => `${n} of ${of} circles. Click an earlier one to go back to it.`,
  stuck: (n: number) => `Stuck, with ${n === 1 ? "a circle" : `${n} circles`} left over. Go back and try another way.`,
  notAMove: "The knight can't get there in one move.",
  circlesOnly: "The knight only lands on the circles.",
  tooEarly: "The flag comes last, and there are other circles left.",
  done: "You did it! Is there any other way?",
  only: "That's the only way.",
  undo: "Undo",
  restart: "Start over",
  cannot: "It can't be done",
  can: "There is a way to do this one.",
  proved: "Right, it can't be done.",
  showLines: "Show the lines",
  hideLines: "Hide the lines",
  newPuzzle: "New puzzle",
  level: "Level",
  backToQuestions: "Go through the questions",
  broken: "This link's puzzle can't be used. Make a new one, or go through the questions.",
  locked: "This link's puzzle can't be used.",

  turns: {
    picture: (n: number, light: number, dark: number) =>
      `The knight has to land on dark, light, dark, light, up to ${n}. With ${light} light and ${dark} dark circles, there is no light circle for number ${n}, and a dark one is left over.`,
    left: "left over",
  },

  practice: {
    ask: "Number the circles in the order the knight lands on them.",
    maybe: "If it can't be done, say so.",
    send: "Check my route",
  },

  board: (size: number) => `Chessboard, ${size} by ${size}`,
  square(p: Errands, square: number, number: number, now: boolean) {
    const where = `row ${rowOf(p.size, square) + 1}, column ${colOf(p.size, square) + 1}, ${colorOf(p.size, square) === LIGHT ? "light" : "dark"}`;
    const what = square === p.knight ? "Start" : number ? `Number ${number}` : "Empty circle";
    return `${what}, ${where}${square === p.last ? ", flag" : ""}${now ? ", the knight is here" : ""}`;
  },
};

/** Why it can't be done, in terms of the board on screen. */
export function reasonWhy(p: Errands): string {
  const [light, dark] = colorsIn(p);
  const [needLight, needDark] = colorsNeeded(p);
  if (whyNot(p) === "colors")
    return `Every move switches between light and dark, so the knight needs ${needLight} light circles and ${needDark} dark ones. Here there are ${light} light and ${dark} dark.`;
  if (whyNot(p) === "ends")
    return "At least two circles have only one line. The knight can get there but can't leave, so each of them would have to come last.";
  return "Every route gets stuck before the last circle.";
}

/** The first board. There are two ways to begin and some dead ends, but going backward there's never a choice. */
export const OPENING: Errands = { size: 4, knight: 1, circles: [0, 7, 8, 9, 14] };
const FLAGGED: Errands = { ...OPENING, last: 0 };
const EIGHT: Errands = { size: 5, knight: 22, circles: [6, 8, 11, 12, 13, 17, 19, 20] };
/** The same, with the middle circle moved to a square of the other color. */
const BROKEN: Errands = { ...EIGHT, circles: [3, 6, 8, 11, 13, 17, 19, 20], maybe: true };

/** The questions, each with the board it's about. `lit` squares are pointed out, and `turns` draws the order of colors. */
export const WALK: readonly (WalkStep & { board: Errands; lines?: true; lit?: number[]; turns?: true })[] = [
  {
    board: FLAGGED,
    prompt: "Now the last circle has a flag. How many circles could the knight have come from, just before it?",
    options: [
      { label: "Only one", correct: true, feedback: "Yes! Only one circle is a knight's move from the flag." },
      { label: "Two", correct: false, feedback: "Count from the flag: two squares one way, then one to the side." },
      { label: "Any of the others", correct: false, feedback: "It still has to be a knight's move away." },
    ],
    why: "So you already know the last two steps, before finding the first one.",
  },
  {
    board: FLAGGED,
    prompt: "Go back one more step, then another. How much choice is there each time?",
    options: [
      { label: "More and more", correct: false, feedback: "Try it on the board. Which circles aren't used yet?" },
      { label: "None: there's one circle each time", correct: true, feedback: "Yes! Backward, there's only one way." },
      { label: "Two circles each time", correct: false, feedback: "Leave out the ones you've already used." },
    ],
    why: "Going forward there were two ways to begin, and one gets stuck. Going backward leads straight to the start.",
  },
  {
    board: EIGHT,
    lines: true,
    lit: [12],
    prompt:
      "Lines now join squares that are one move apart, so the board is a map. The circle in the middle has only one line. When does the knight land on it?",
    options: [
      { label: "First", correct: false, feedback: "If it goes there first, how does it get to the second circle?" },
      { label: "Somewhere in the middle", correct: false, feedback: "It needs one line to arrive. How does it leave?" },
      { label: "Last", correct: true, feedback: "Yes! It has to stop there." },
    ],
    why: "The knight arrives along the only line, and there's no other line to leave by. So nobody had to mark the end: the map shows it.",
  },
  {
    board: EIGHT,
    prompt: "Look at the colors of the squares. What happens to the color with every move?",
    options: [
      { label: "It always switches", correct: true, feedback: "Yes! From light to dark, or from dark to light." },
      { label: "It always stays the same", correct: false, feedback: "Try a move, and look at both squares." },
      {
        label: "Sometimes one, sometimes the other",
        correct: false,
        feedback: "Can you find a move that keeps the color?",
      },
    ],
    why: "A move goes 3 squares in all, and each of them switches the color. So with eight circles, four must be light and four dark.",
  },
  {
    board: BROKEN,
    prompt: "One circle has moved, so now 3 are light and 5 are dark. Can the knight still land on all eight?",
    options: [
      {
        label: "Yes, with enough tries",
        correct: false,
        feedback: "Which color is the first circle? The second? Keep going.",
      },
      { label: "No, however long you try", correct: true, feedback: "Yes, and you know without trying every route!" },
      { label: "There's no way to know", correct: false, feedback: "Which colors would the eight circles need to be?" },
    ],
    why: "The knight starts on light, so it lands on dark, light, dark, light, and so on. The 8th has to be light, but all 3 light circles are used by then. A dark one is always left over.",
    turns: true,
  },
];
export const NAMES =
  "Starting from the end is called working backward. Mathematicians call a map of dots and lines a graph.";
