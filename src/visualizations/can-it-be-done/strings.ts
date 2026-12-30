import type { WalkStep } from "../../core/puzzles";
import { argumentFor } from "./arguments";
import type { Board } from "./logic";

export const PARTS = ["question", "try", "color", "reason", "any", "hands", "socks", "names"] as const;
export type Part = (typeof PARTS)[number];

/** The board everything starts from: 8 by 8, with two opposite corners cut off. */
export const BIG: Board = { rows: 8, cols: 8, cut: [0, 63] };
export const SMALL: Record<"4" | "6", Board> = {
  "4": { rows: 4, cols: 4, cut: [0, 15] },
  "6": { rows: 6, cols: 6, cut: [0, 35] },
};
/** The reason it can't be covered, as steps to put in order. */
export const REASON_STEPS = argumentFor({ kind: "board", ...BIG }, { arg: "no", said: [30, 32] }).lines;

/** The handshakes on the Learn page: 5 people, 3 each. */
export const FIVE = [3, 3, 3, 3, 3];
/** The drawer of socks: how many of each color. */
export const DRAWER = [6, 5, 4, 3];

export const TRY_WALK: readonly WalkStep[] = [
  {
    prompt: "Say you tried 20 ways, and 2 squares were left over every time. Does that show it can't be done?",
    options: [
      {
        label: "Yes, 20 tries is enough",
        correct: false,
        feedback: "There are far more than 20 ways to put down dominoes. What about the ones you didn't try?",
      },
      {
        label: "No, there could be a way you missed",
        correct: true,
        feedback: "Right. Trying can show that something works, but not that it never will.",
      },
    ],
    why: "To show that it can't be done, you need a reason that covers every way at once. Next, look for one.",
  },
];

export const COLOR_WALK: readonly WalkStep[] = [
  {
    prompt: "Put down a few dominoes. What does each one cover?",
    options: [
      {
        label: "It depends where it goes",
        correct: false,
        feedback: "Try it both ways, across and down. Look at the count below the board.",
      },
      { label: "One light square and one dark square", correct: true, feedback: "Yes, wherever it goes." },
      {
        label: "Two squares of the same color",
        correct: false,
        feedback: "Look at two squares that touch. What colors are they?",
      },
    ],
    why: "Squares that touch are always different colors, and a domino covers two that touch.",
  },
  {
    prompt: "This board has 16 light squares and 18 dark ones. After 16 dominoes, what could be left?",
    options: [
      {
        label: "One light and one dark",
        correct: false,
        feedback: "16 dominoes cover 16 light squares. How many light ones are left?",
      },
      { label: "Nothing", correct: false, feedback: "16 dominoes cover 16 dark squares, and there are 18." },
      { label: "Two dark squares", correct: true, feedback: "Yes. Every light square is covered." },
    ],
    why: "Two dark squares never touch, so no domino can cover both. It can't be done, whatever you try.",
  },
  {
    prompt: "Back to the 8 by 8 board. Both of its missing corners were light. Can 31 dominoes cover what's left?",
    options: [
      {
        label: "Yes, because 31 × 2 = 62",
        correct: false,
        feedback: "The number of squares is right. What about the colors?",
      },
      { label: "No, because the colors aren't equal", correct: true, feedback: "Yes: 30 light and 32 dark." },
      {
        label: "Nobody can know without trying every way",
        correct: false,
        feedback: "The colors tell you something about every way at once. How many of each are left?",
      },
    ],
    why: "31 dominoes cover 31 light squares and 31 dark ones. This board has 30 light and 32 dark. No way can ever work.",
  },
];

export const HANDS_WALK: readonly WalkStep[] = [
  {
    prompt: "What does one handshake do to the total of everyone's handshakes?",
    options: [
      { label: "Adds 1", correct: false, feedback: "Join two people, and look at both of their numbers." },
      { label: "Adds 2", correct: true, feedback: "Yes, 1 for each person." },
      {
        label: "It depends who shakes hands",
        correct: false,
        feedback: "Try a few different pairs. How many people's numbers go up?",
      },
    ],
    why: "Every handshake has two people in it, and it counts for both.",
  },
  {
    prompt: "So what kind of number is the total, however people shake hands?",
    options: [
      { label: "Always even", correct: true, feedback: "Yes. It goes up by 2 every time." },
      { label: "Always odd", correct: false, feedback: "Start from 0 and add 2 a few times." },
      {
        label: "Sometimes even, sometimes odd",
        correct: false,
        feedback: "Start from 0 and add 2 a few times. Do you ever get an odd number?",
      },
    ],
    why: "Starting from 0 and adding 2 each time, you only ever reach even numbers.",
  },
  {
    prompt: "Five people want 3 handshakes each. Can it be done?",
    options: [
      {
        label: "Yes, there's a way",
        correct: false,
        feedback: "What would the total be? Is that a total you can reach?",
      },
      { label: "No, because 5 × 3 = 15, and 15 is odd", correct: true, feedback: "Yes. That's the whole reason." },
      {
        label: "No, because I couldn't find a way",
        correct: false,
        feedback: "It's true that there's no way, but not finding one doesn't show it. What's the total?",
      },
    ],
    why: "The total has to be even, and this one isn't. You don't need to draw a thing.",
  },
];

export const SOCKS_WALK: readonly WalkStep[] = [
  {
    prompt: "Two socks could match. So is it certain with 2?",
    options: [
      { label: "Yes, they could match", correct: false, feedback: "They could. But could they also be different?" },
      { label: "No, they could be different", correct: true, feedback: "Right. “Could” isn't “must”." },
    ],
    why: "Certain means it works with the worst luck too. So plan for the unluckiest grab.",
  },
  {
    prompt: "How many socks do you need to be certain of a pair?",
    options: [
      { label: "4", correct: false, feedback: "Four socks could be one of each color. Then there's no pair." },
      { label: "5", correct: true, feedback: "Yes, 1 more than the unluckiest grab." },
      { label: "7", correct: false, feedback: "That's certain, but fewer will do. How big is the unluckiest grab?" },
    ],
    why: "The unluckiest grab is 4 socks, one of each color. The next sock must match one of them.",
  },
  {
    prompt: "Now you want 3 socks of the same color. How many do you need?",
    options: [
      { label: "6", correct: false, feedback: "Six socks could be 2 red, 2 blue and 2 green." },
      { label: "8", correct: false, feedback: "Eight socks could be 2 of each color. That's still unlucky." },
      { label: "9", correct: true, feedback: "Yes." },
    ],
    why: "The unluckiest grab is 2 of each color, which is 8 socks. So you need 9.",
  },
];

export const S = {
  params: {
    part: "Part",
    parts: {
      question: "1. A board with two corners gone",
      try: "2. Try a smaller one",
      color: "3. Color it",
      reason: "4. Put the reason in order",
      any: "5. Cut any two squares",
      hands: "6. Handshakes",
      socks: "7. Socks in the dark",
      names: "8. What these are called",
    },
    level: "Practice level",
    way: "Way to practice",
    problem: "Problem",
    problemHint: "Opens the page on one problem. Make a new one from the last part.",
  },
  levels: { "1": "1. Pair them up", "2": "2. The unluckiest grab", "3": "3. Color it" },
  ways: { solve: "Solve it", spot: "Spot the mistake" },
  back: "Back",
  next: "Next",
  skip: "Skip",
  part: (at: number) => `Part ${at + 1} of ${PARTS.length}`,
  reasonWords: { why: "Show me why", more: "Next step", again: "See it again" },

  board: {
    label: (b: Board) => `A board ${b.rows} squares tall and ${b.cols} wide, with ${b.cut.length} cut away`,
    square: (row: number, col: number, dark: boolean | null, state: string) =>
      `Row ${row}, column ${col}${dark === null ? "" : dark ? ", dark" : ", light"}${state}`,
    covered: ", covered",
    chosen: ", chosen",
    how: "Drag across two squares that touch, or click one and then the other. Click a domino to take it off.",
    apart: "Those two squares don't touch, so a domino can't cover both.",
  },
  question: {
    ask: "Can dominoes cover this board?",
    says: "Two opposite corners of an 8 by 8 board are gone, so 62 squares are left. A domino covers 2 squares that touch. So 31 dominoes would be exactly the right number.",
    guess: "What do you think?",
    guesses: ["Yes, they can", "No, they can't", "I'm not sure"],
    kept: "Keep that in mind. This board is a lot to try, so start with a smaller one.",
  },
  try: {
    ask: "Can dominoes cover a smaller one?",
    sizes: { "4": "4 by 4", "6": "6 by 6" },
    clear: "Take them all off",
    going: (down: number, left: number) => `${down} ${down === 1 ? "domino" : "dominoes"} down, ${left} squares left.`,
    stuck: (left: number) => `No more dominoes fit, and ${left} squares are left. Move some and try again.`,
    quit: "I've tried enough",
    questions: "Try a few ways first. Then answer this.",
  },
  color: {
    ask: "What if you color the squares?",
    says: "The colors take turns, like on a checkerboard. Light squares have a ring, and dark ones have a dot.",
    covered: "Covered",
    left: "Left",
    light: "Light",
    dark: "Dark",
    big: "8 by 8: 30 light squares and 32 dark ones.",
  },
  reason: {
    ask: "Put the reason in order",
    says: "These four steps show that dominoes can't cover the 8 by 8 board. A step can only use the ones before it.",
    check: "Check it",
    wrong: "The marked step uses something that hasn't been shown yet.",
    right: "That settles it. It covers every way of putting down dominoes, even the ones nobody has tried.",
  },
  any: {
    ask: "What if you cut two other squares?",
    says: "Cut away any two squares of this 6 by 6 board.",
    first: "Click a square to cut it away.",
    second: "Now cut one more.",
    same: (light: number, dark: number) =>
      `Those were the same color. That leaves ${light} light and ${dark} dark, so it can't be covered. Try two different colors.`,
    different: "Those were different colors, so 17 of each are left. Does that mean it can be covered?",
    careful:
      "Equal colors only mean that this reason doesn't rule it out. To show it can be done, you need a way to do it.",
    steps: [
      "This loop goes through every square of the board, and its colors take turns.",
      "Your cuts leave the loop in one or two pieces. Each piece has one light and one dark square at its two ends, so it has an even number of squares.",
      "So you can put dominoes along each piece, with nothing left over.",
    ],
    lesson: "That works for any two squares of different colors. One reason covers every choice.",
    again: "Cut two others",
  },
  hands: {
    ask: "Can five people shake 3 hands each?",
    says: "Everyone shakes hands only with others in this group, and nobody shakes the same person's hand twice. Click two people, or drag from one to the other.",
    total: (n: number) => `Total of everyone's handshakes: ${n}`,
    clear: "Start over",
    change: "What if Ana wanted 4?",
    changed:
      "Now the total would be 4 + 3 + 3 + 3 + 3 = 16, which is even. That doesn't show it can be done. Only a way to do it shows that. Can you find one?",
    changeBack: "Back to 3 each",
    did: "Everyone has the right number. You found a way, so it can be done.",
  },
  socks: {
    ask: "How many socks must you take?",
    says: "The drawer is dark, so you can't see the colors. You want 2 socks of the same color, and you want to be certain.",
    build: "Build the unluckiest grab: as many socks as you can, with no pair.",
    pair: "That grab has a pair. An unluckier one wouldn't.",
    more: (n: number) => `${n} ${n === 1 ? "sock" : "socks"} and no pair. Could it be even unluckier?`,
    most: "4 socks and still no pair. That's as unlucky as it gets, because the next one must match.",
  },
  names: {
    ask: "What these are called",
    list: [
      {
        name: "Coloring argument",
        means: "Color the squares, then count each color.",
        such: ["A domino covers one light and one dark, so equal numbers are needed."],
      },
      {
        name: "Parity",
        means: "Whether a number is odd or even.",
        such: ["Each handshake adds 2, so the total can't be odd."],
      },
      {
        name: "Invariant",
        means: "Something that stays the same whatever you do.",
        such: [
          "However you place dominoes, they cover as many light squares as dark.",
          "However people shake hands, the total is even.",
        ],
      },
      {
        name: "Pigeonhole principle",
        means: "With more things than boxes, some box gets at least two.",
        such: ["5 socks and 4 colors: two socks must share a color."],
      },
    ],
    close: "To show it can be done, do it. To show it can't, find a reason that covers every way.",
    try: "Try one yourself. Nothing here is scored.",
  },

  problem: {
    make: "New problem",
    level: "Level",
    backToTour: "Back to the tour",
    broken: "This link's problem can't be used. Make a new one, or go back to the tour.",
    locked: "This link's problem can't be used.",
    right: "Correct!",
    wrong: "Not yet.",
  },
  play: {
    pairsAsk: "Can everyone get the right number?",
    pairsHow: "Click two of them to join them, or drag from one to the other. Do it again to undo it.",
    full: (name: string, n: number) => `${name} already has ${n}.`,
    total: "So far",
    boardAsk: "Can dominoes cover this board?",
    grabAsk: (n: string, want: string) => `How many ${n} must you take to be certain of ${want}?`,
    grabSays: (many: string, where: string) => `These ${many} are ${where}, so you can't see what you're taking.`,
    grabHow: "First build the unluckiest grab: as many as you can take without getting it.",
    grabNow: (n: number, things: string) => `Your grab: ${n} ${things}`,
    fewer: (color: string) => `One fewer ${color}`,
    more: (color: string) => `One more ${color}`,
    ofColor: (n: number, all: number, color: string) => `${n} of ${all} ${color}`,
    certain: "Then choose how many you need to be certain.",
    colors: "Color the squares",
    noColors: "Hide the colors",
    clear: "Clear",
    send: "Send it",
    sendWay: "This works",
    cannot: "It can't be done",
    because: "Why not? Choose the reason that settles it.",
    keepTrying: "Keep trying",
    couldBe: "You found a way, so it can be done.",
    evenOnly: "The total is even, but that alone doesn't show it. Your picture does.",
    equalOnly: "The colors are equal, but that alone doesn't show it. Your dominoes do.",
    cantBe: (why: string) => `It can't be done. ${why}`,
    pairsSum: (sum: string, total: number) => `${sum} = ${total}, which is odd.`,
    boardCount: (light: number, dark: number) => `There are ${light} light squares and ${dark} dark ones.`,
    grabWhy: (grab: string, n: number, want: string) =>
      `The unluckiest grab is ${grab}: ${n} in all. The next one must give you ${want}.`,
    classmate: "A classmate says:",
    givenPairs: (n: number, all: string) => `${n} ${all}, each with a number.`,
    givenGrab: (place: string, list: string) => `${place[0].toUpperCase()}${place.slice(1)} has ${list}.`,
    givenBoard: (rows: number, cols: number, cut: number) =>
      `A ${rows} by ${cols} board with ${cut} ${cut === 1 ? "square" : "squares"} cut away.`,
    hints: {
      pairs: [
        "What does each one you draw add to the total?",
        "Add up all the numbers. Is the total odd or even?",
        "Start with whoever needs the most.",
      ],
      board: [
        "Color the squares. What does each domino cover?",
        "Count the light squares and the dark ones.",
        "Start with a square that touches only one other, or a corner.",
      ],
      grab: [
        "Take one of each color. Do you have it yet?",
        "Keep adding to your grab, as long as it doesn't have what you want.",
        "Whatever comes after the unluckiest grab must give it to you.",
      ],
    },
  },
};
