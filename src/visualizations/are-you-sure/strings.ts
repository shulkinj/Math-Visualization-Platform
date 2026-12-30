import type { WalkStep } from "../../core/puzzles";
import type { Verdict } from "./claims";
import type { Backing } from "./practice";

export const PARTS = ["circle", "formula", "odds", "lines", "names"] as const;
export type Part = (typeof PARTS)[number];

/** The words this activity puts on screen. Names for things wait for the last part. */
export const S = {
  params: {
    part: "Start at",
    parts: {
      circle: "1. Dots on a circle",
      formula: "2. Always prime?",
      odds: "3. Two odd numbers",
      lines: "4. Two crossing lines",
      names: "5. Names, and proofs to try",
    } satisfies Record<Part, string>,
    level: "Level for new problems",
    way: "Way to work on them",
    problem: "Problem",
    problemHint: "Made by “New problem”. Leave it empty to start with the questions.",
  },
  levels: { "1": "1. Always, sometimes, never", "2": "2. Dot proofs" },
  ways: { build: "Build the proof", spot: "Spot the mistake" },

  part: (i: number) => `Part ${i + 1} of ${PARTS.length}`,
  back: "Back",
  next: "Next",
  skip: "Skip ahead",

  circle: {
    ask: "How many regions will six dots make?",
    how: "Put dots on the circle. Every pair gets joined by a line.",
    add: "Add a dot",
    dots: "Dots",
    regions: "Regions",
    guess: "Your guess for six dots",
    less: "One less",
    more: "One more",
    lock: "Lock in my guess",
    locked: (n: number) => `Your guess is ${n}. Add the sixth dot and see.`,
    counting: (n: number) => `Counting… ${n}`,
    result: (n: number, guess: number | null) =>
      `${n} regions${guess === null ? "" : guess === n ? ", just as you guessed" : `. You guessed ${guess}`}.`,
    surprise: "1, 2, 4, 8, 16… and then 31, not 32. Five examples in a row pointed the wrong way.",
    drag: "Drag the dots, or use the arrow keys. Can you ever get 32? Three lines never cross at one point here, because that would lose a region.",
    restart: "Start over",
    dot: (i: number) => `Dot ${i + 1}`,
    picture: (dots: number, regions: number) =>
      `A circle with ${dots} ${dots === 1 ? "dot" : "dots"} on it, all joined by lines, making ${regions} ${regions === 1 ? "region" : "regions"}`,
  },

  formula: {
    ask: "Is n² + n + 11 always prime?",
    how: "A prime number can't be split into equal groups, except groups of 1. Choose numbers for n, and try to find one that breaks the pattern.",
    numbers: "Numbers for n",
    prime: "prime",
    notPrime: (a: number, b: number) => `${a} × ${b}, not prime`,
    start: "Choose a number.",
    soFar: (n: number) => `${n} ${n === 1 ? "number" : "numbers"} tried, and every answer is prime. Are you sure yet?`,
    earlier: "That breaks the pattern! Is there a smaller n that breaks it too?",
    found: "That's the first one. It works for every n from 1 to 9, and then breaks at 10.",
    why: "At n = 10, all three parts are made of 11s: 10 × 10 + 10 is 10 × 11, and then there's one more 11. That makes 11 × 11.",
    lesson: "Nine examples couldn't prove it. One was enough to end it.",
  },

  odds: {
    ask: "What happens when you add two odd numbers?",
    how: "Each odd number is pairs of dots, with one left over. Change the numbers, and slide them together.",
    first: "First number",
    second: "Second number",
    smaller: "2 less",
    bigger: "2 more",
    together: "Slide them together",
    apart: "Pull them apart",
    joined: "The two leftover dots make a new pair, so nothing is left over.",
    waiting: "One dot is left over in each number.",
    hide: "Hide how many pairs",
    show: "Show the pairs",
    hidden: "Now nobody knows the numbers. Does it still work?",
    pairs: "some pairs",
    picture: (a: string, b: string, joined: boolean) =>
      `${a} dots and ${b} dots, in pairs. ${joined ? "The two leftover dots have joined to make a pair." : "Each has one dot left over."}`,
    unknown: "an odd number of",
  },

  lines: {
    ask: "Why do the angles across from each other always match?",
    how: "Drag either line, or use the arrow keys on its ends.",
    why: "Show me why",
    more: "Go on",
    again: "See it again",
    end: (line: string, end: number) => `${line} line, end ${end}`,
    steps: [
      "Look at a and b. Together they fill one side of a straight line, so a + b = 180°.",
      "Now look at c and b. They fill one side of the other straight line, so c + b = 180°.",
      "So a and c are both what's left when you take b from 180°. They have to match, however the lines are turned.",
    ],
    picture: (a: number, b: number) =>
      `Two crossing lines. Angles a and c are ${a} degrees each. Angles b and d are ${b} degrees each.`,
  },

  names: {
    ask: "What to call what you just did",
    list: [
      {
        name: "Conjecture",
        means: "Something you think is true, but haven't proved.",
        such: "“Six dots will make 32 regions” was a conjecture.",
      },
      {
        name: "Counterexample",
        means: "One example that shows a claim isn't always true.",
        such: "n = 10 was a counterexample for n² + n + 11.",
      },
      {
        name: "Proof",
        means: "Reasons that cover every case, even the ones nobody has tried.",
        such: "The two leftover dots pairing up proved that odd + odd is even.",
      },
    ],
    close: "Examples can fool you. A reason can't.",
    try: "Now try one yourself. Nothing here is scored.",
  },

  problem: {
    level: "Level",
    make: "New problem",
    backToTour: "Go through the questions",
    broken: "This link's problem can't be used. Make a new one, or go through the questions.",
    locked: "This link's problem can't be used.",
    right: "That's right!",
    wrong: "Not yet.",
  },

  judge: {
    ask: "Is this always, sometimes or never true?",
    about: (about: string) => `It's about ${about}.`,
    verdicts: { always: "Always", sometimes: "Sometimes", never: "Never" } satisfies Record<Verdict, string>,
    works: "Choose a number that works",
    fails: "Choose a number that doesn't",
    because: "Which one proves it?",
    backing: (kind: Backing, verdict: "always" | "never", claim: { because: string; unfit: string }) =>
      ({
        proof: claim.because,
        examples: "I tried several numbers, and it came out the same every time.",
        claim: `The claim is ${verdict} true, so it ${verdict === "always" ? "works for every number" : "doesn't work for any number"}.`,
        unfit: claim.unfit,
      })[kind],
    send: "Check my answer",
    hintTry: (list: string) => `Try numbers of different kinds, such as ${list}.`,
    hintSome: (n: string) => `Work out what happens with ${n}, and then with a very different number.`,
    hintNone: "No number here breaks the pattern. Look for a reason that covers every number at once.",
  },

  order: {
    prove: "Prove it:",
    how: (shows: string) =>
      `Click the steps in an order that makes sense. The pictures show ${shows}, but the words are about any numbers.`,
    send: "Check my proof",
    done: "Every step follows from the ones before it, and none of them depends on which numbers you chose. That's a proof.",
    hintFirst: "Which steps don't need anything to come first? Start with one of those.",
    hintNext: (says: string) => `This step can come next: “${says}”`,
    hintLoose: (n: number) => `Read step ${n}. Which other step does it talk about?`,
  },

  spot: {
    claim: "A classmate is thinking about this claim:",
    proof: "A classmate wants to prove this:",
    picture: (step: number) => `The picture for step ${step}`,
  },
};

export const ODDS_WALK: readonly WalkStep[] = [
  {
    prompt: "You can change both numbers. What stays the same every time?",
    options: [
      { label: "How many pairs there are", correct: false, feedback: "Make one of the numbers bigger. What changes?" },
      { label: "One dot is left over in each", correct: true, feedback: "Yes! That's what makes a number odd." },
      { label: "The total", correct: false, feedback: "Try 3 and 5, then 7 and 9. Is the total the same?" },
    ],
    why: "Odd means pairs with one left over. So two odd numbers always bring exactly two leftover dots, and those make a pair.",
  },
  {
    prompt: "How is this different from trying lots of odd numbers?",
    options: [
      {
        label: "It's a longer list of examples",
        correct: false,
        feedback: "Hide how many pairs there are. Which example is it now?",
      },
      {
        label: "It isn't, because it could still break later",
        correct: false,
        feedback: "To break, an odd number would need something other than one dot left over. Could one?",
      },
      {
        label: "The reason works for every odd number at once",
        correct: true,
        feedback: "Yes! Even for odd numbers nobody has ever written down.",
      },
    ],
    why: "The dots on a circle gave a pattern with no reason behind it, and it broke. This comes with a reason, so it can't.",
  },
];
