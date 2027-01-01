import type { WalkStep } from "../../core/puzzles";
import { show, type Claim, type Verdict } from "./claims";
import type { FlawKind } from "./flaws";
import type { Backing } from "./practice";

export const PARTS = [
  "circle",
  "formula",
  "sort",
  "odds",
  "reasons",
  "lines",
  "parallel",
  "triangle",
  "names",
] as const;
export type Part = (typeof PARTS)[number];

/** The words this activity puts on screen. Names for things wait for the last part. */
export const S = {
  params: {
    part: "Start at",
    parts: {
      circle: "1. Dots on a circle",
      formula: "2. Always prime?",
      sort: "3. Always, sometimes, never",
      odds: "4. Two odd numbers",
      reasons: "5. Does this prove it?",
      lines: "6. Two crossing lines",
      parallel: "7. Two lines and a crossing line",
      triangle: "8. A triangle's angles",
      names: "9. Names, and proofs to try",
    } satisfies Record<Part, string>,
    level: "Level for new problems",
    way: "Way to work on them",
    problem: "Problem",
    problemHint: "Made by “New problem”. Leave it empty to start with the questions.",
  },
  levels: {
    "1": "1. Always, sometimes, never",
    "2": "2. Dot proofs",
    "3": "3. Lines and angles",
    "4": "4. Triangles",
    "5": "5. Four sides",
  },
  ways: { build: "Build the proof", spot: "Spot the mistake" },

  part: (i: number) => `Part ${i + 1} of ${PARTS.length}`,
  back: "Back",
  next: "Next",
  skip: "Skip ahead",

  /** Showing a reason a step at a time. */
  notReady: "There's something left to fill in first.",
  /** A line or a corner dragged as far as it goes. */
  tooFar: "It stops here, so that there's room to see every angle.",

  reason: { why: "Show me why", more: "Next step", again: "See it again" },

  circle: {
    ask: "How many regions will six dots make?",
    how: "Put dots on the circle. Every pair gets joined by a line.",
    add: "Add a dot",
    dots: "Dots",
    regions: "Regions",
    guess: "Your guess for six dots",
    less: "One less",
    least: "There's always at least 1 region.",
    most: "Guesses stop at 99 here.",
    more: "One more",
    lock: "Lock in my guess",
    locked: (n: number) => `Your guess is ${n}. Add the sixth dot and see.`,
    counting: (n: number) => `Counting… ${n}`,
    result: (n: number, guess: number | null) =>
      `${n} regions${guess === null ? "" : guess === n ? ", just as you guessed" : `. You guessed ${guess}`}.`,
    surprise: "1, 2, 4, 8, 16… and then 31, not 32. Five examples in a row pointed to the wrong answer.",
    lines: "Lines",
    crossings: "Crossings",
    steps: [
      "Doubling was never the reason. An empty circle is 1 region. Each new line adds 1 region, and 1 more for every line it crosses.",
      "So the number of regions is 1 + lines + crossings. Check it in every column of the table.",
      "Six dots have 15 lines and 15 crossings. 1 + 15 + 15 = 31.",
      "Seven dots have 21 lines and 35 crossings, so they make 1 + 21 + 35 = 57 regions. The reason tells you that without drawing it.",
    ],
    drag: "Drag the dots, or use the arrow keys. Can you ever get 32? Three lines never cross at one point here, because that would lose a region.",
    restart: "Start over",
    dot: (i: number) => `Dot ${i + 1}`,
    picture: (dots: number, regions: number) =>
      `A circle with ${dots} ${dots === 1 ? "dot" : "dots"} on it, all joined by lines, making ${regions} ${regions === 1 ? "region" : "regions"}`,
  },

  formula: {
    ask: (k: number) => `Is n² + n + ${k} always prime?`,
    how: "A prime number can't be split into equal groups, except groups of 1. Choose numbers for n, and try to find one that breaks the pattern.",
    numbers: "Numbers for n",
    prime: "prime",
    notPrime: (a: number, b: number) => `${a} × ${b}, not prime`,
    start: "Choose a number.",
    soFar: (n: number) => `${n} ${n === 1 ? "number" : "numbers"} tried, and every answer is prime. Are you sure yet?`,
    earlier: "That breaks the pattern! Is there a smaller n that breaks it too?",
    which: "Formula to test",
    other: (k: number) => `n² + n + ${k}`,
    found: (n: number) => `That's the first one. Every n from 1 to ${n - 1} gives a prime, and then n = ${n} doesn't.`,
    why: (n: number) =>
      `Here is why. ${n} × ${n} + ${n} is the same as ${n} groups of ${n + 1}. Adding ${n + 1} makes one more group, so the total is ${n + 1} × ${n + 1}.`,
    lesson: (n: number) => `${n - 1} examples didn't prove it. 1 example was enough to show it's false.`,
    tryOther: (k: number) => `Now test n² + n + ${k}. Can you guess where it breaks?`,
    longer: "The same thing happens to n² + n + 41. Every n from 1 to 39 gives a prime, and then n = 40 gives 41 × 41.",
  },

  sort: {
    ask: "Is it always, sometimes or never true?",
    how: "Try some numbers. Then decide.",
    numbers: "Numbers to try",
    works: "works",
    fails: "doesn't work",
    start: "Click a number to try it.",
    claims: "Claims",
    claim: (i: number) => `Claim ${i}`,
    both: (works: string, fails: string) =>
      `Yes, sometimes. ${works} works and ${fails} doesn't, and those two numbers are all you need.`,
    settled: {
      always: "Yes, always. But trying numbers didn't prove it, because you can't try them all. A reason does.",
      never: "Yes, never. But trying numbers didn't prove it, because you can't try them all. A reason does.",
    },
    showBoth: "You're right. To show it, find one number that works and one that doesn't.",
    look: "Look at the numbers you tried. Do they all agree with that?",
  },

  odds: {
    ask: "What happens when you add two odd numbers?",
    how: "Each odd number is pairs of dots, with one left over. Change the numbers, and slide them together.",
    first: "First number",
    second: "Second number",
    smaller: "2 less",
    least: "1 is the smallest odd number of dots you can have.",
    most: (n: number) =>
      `${n} is the most that fits here. To think about any odd number, hide how many pairs there are.`,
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

  reasons: {
    ask: "Does this prove it?",
    how: "Read what the student says. Does it show for sure that the claim is right?",
    claim: "The claim:",
    says: "A student says:",
    yes: "Yes, it proves it",
    no: "No, it doesn't",
    right: (proves: boolean) => (proves ? "Right, this proves it." : "Right, this doesn't prove it."),
    before: "Previous",
    after: "Next one",
    count: (i: number, of: number) => `${i} of ${of}`,
  },

  lines: {
    ask: "Why do the angles across from each other always match?",
    how: "Drag either line, or use the arrow keys on its ends.",
    end: (line: string, end: number) => `${line} line, end ${end}`,
    steps: [
      "Angles a and b fill one side of the yellow line. A straight line is 180°, so a + b = 180°.",
      "Angles c and b fill one side of the other line, so c + b = 180° too.",
      "So a and c are both 180° − b. That means a = c, however you turn the lines.",
    ],
    lesson:
      "Angles across from each other are called opposite angles, or vertical angles. Now that you've proved they match, you can use that to prove other things.",
    picture: (a: number, b: number) =>
      `Two crossing lines. Angles a and c are ${a} degrees each. Angles b and d are ${b} degrees each.`,
  },

  parallel: {
    ask: "Why do angles c and e always match?",
    how: "The two flat lines go in the same direction, so they never meet. Drag the line that crosses them.",
    uses: "You can use what you just proved: opposite angles match.",
    end: (i: number) => `Crossing line, end ${i}`,
    steps: [
      "Slide the top line down the crossing line. It never turns, so it lands exactly on the bottom line, and angle a lands on angle e. So a = e.",
      "Angles a and c are opposite angles. You proved that those match, so a = c.",
      "Angles c and e are both equal to a. So c = e, however the crossing line leans.",
    ],
    lesson:
      "Angles c and e are called alternate angles, or alternate interior angles. They're between the two lines, on different sides of the crossing line.",
    picture: (a: number) =>
      `Two lines going the same way, and a third crossing both. Angles a and c at the top and angle e at the bottom are ${a} degrees each.`,
  },

  triangle: {
    ask: "Why do a triangle's angles always add up to 180°?",
    how: "Drag the top of the triangle, or use the arrow keys. The total stays the same, but trying triangles isn't a proof.",
    uses: "You can use what you just proved: alternate angles match.",
    top: "Top of the triangle",
    steps: [
      "Draw a line through the top, in the same direction as the bottom side.",
      "The left side crosses both of those lines. The two angles marked a are alternate angles, so they match.",
      "The right side crosses them both too. The two angles marked b are alternate angles, so they match.",
      "At the top, a, c and b fill one side of a straight line. So a + b + c = 180°, in any triangle.",
    ],
    picture: (a: number, b: number, c: number) =>
      `A triangle. Its bottom angles are ${a} and ${b} degrees, and its top angle is ${c} degrees.`,
  },

  names: {
    ask: "What to call what you just did",
    list: [
      {
        name: "Conjecture",
        means: "A claim that you think is true, but haven't proved.",
        such: ["“Six dots will make 32 regions.”", "“n² + n + 11 is always prime.”"],
      },
      {
        name: "Counterexample",
        means: "One example that shows a claim isn't always true.",
        such: ["Six dots make 31 regions, not 32.", "When n = 10, n² + n + 11 is 11 × 11."],
      },
      {
        name: "Proof",
        means: "Steps that show a claim is true every time, even for examples nobody has tried.",
        such: ["The 2 leftover dots make a pair, so odd + odd is even.", "a and c are both 180° − b, so a = c."],
      },
      {
        name: "Theorem",
        means: "A claim that has been proved. You can use it to prove new ones.",
        such: ["Opposite angles match → alternate angles match → a triangle's angles add up to 180°."],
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
    because: "Which reason proves it?",
    backing: (kind: Backing, verdict: "always" | "never", claim: { because: string; unfit: string }) =>
      ({
        proof: claim.because,
        examples: `I tried a few numbers, and it ${verdict === "always" ? "worked every time" : "never worked"}.`,
        claim: `The claim is ${verdict} true, so it ${verdict === "always" ? "works for every number" : "doesn't work for any number"}.`,
        unfit: claim.unfit,
      })[kind],
    send: "Check my answer",
    hintTry: (list: string) => `Try very different numbers, such as ${list}.`,
    hintSome: (n: string) => `Try ${n}. Then try a very different number.`,
    hintNone: "All of these numbers come out the same way. Look for a reason that works for every number.",
  },

  order: {
    prove: "Prove it:",
    how: (shows: string) =>
      `Put the steps in order, so each one follows from the steps above it. The pictures show ${shows}, but your proof must work for any numbers.`,
    send: "Check my proof",
    done: "Every step follows from the steps above it, and it works for any numbers. That's a proof.",
    hintFirst: "Some steps don't need any other step first. Start with one of those.",
    hintNext: (says: string) => `This step can come next: “${says}”`,
    hintLoose: (n: number) => `Step ${n} comes too early. Which step does it need first?`,
  },

  prove: {
    told: "You're told:",
    how: "Put the steps in order, so each one follows from the steps above it.",
    extra: "One step doesn't belong, so leave it out.",
    reasons: "Choose a reason under each step that asks why.",
    dashed: "A step in the proof draws the dashed line.",
    known: "What you can use",
    figure: "The figure for this proof",
    done: "Every step follows, and it works for any figure like this one. That's a proof.",
    left: (says: string, why: string) => `You left out “${says}”. ${why}`,
    extraSays: "This step doesn't belong.",
    reasonSays: "This reason doesn't fit.",
    hintExtra: (why: string) => `One step doesn't belong. ${why}`,
    hintReason: (n: number, says: string) => `The reason for step ${n} is: “${says}”`,
  },

  spot: {
    claim: "A classmate is deciding if this is always, sometimes or never true:",
    proof: "A classmate wants to prove this:",
    picture: (step: number) => `The picture for step ${step}`,
  },
};

export const ODDS_WALK: readonly WalkStep[] = [
  {
    prompt: "You can change both numbers. What is the same every time?",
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
    why: "With the dots on a circle, we had a pattern but no reason, and the pattern broke. Here we have a reason that covers every odd number.",
  },
];

/** Claims to sort, different from the ones in practice. */
export const SORTS: readonly (Omit<Claim, "about" | "unfit"> & { nudge: string })[] = [
  {
    id: "triple-bigger",
    says: "Multiplying a number by 3 makes it bigger.",
    pool: [-4, -1, 0, 0.5, 1, 2, 5, 10],
    holds: (n) => 3 * n > n,
    tells: (n, ok) =>
      `3 × ${n < 0 ? `(${show(n)})` : n} = ${show(3 * n)}, which is ${ok ? "" : "not "}bigger than ${show(n)}.`,
    because: "It works for numbers above 0. It doesn't work for 0 or negative numbers.",
    nudge: "Try a positive number, and then a negative one.",
  },
  {
    id: "twice-itself",
    says: "A number plus itself is the same as 2 times the number.",
    pool: [-4, -1, 0, 0.5, 1, 2, 5, 10],
    holds: (n) => n + n === 2 * n,
    tells: (n) => {
      const x = n < 0 ? `(${show(n)})` : show(n);
      return `${show(n)} + ${x} = ${show(2 * n)}, and 2 × ${x} = ${show(2 * n)}.`;
    },
    because:
      "The reason: 2 times a number means two of that number added together. That's true whatever the number is.",
    nudge: "Try a few more numbers. Do any of them come out differently?",
  },
  {
    id: "plus-two-same",
    says: "Adding 2 to a number leaves it the same.",
    pool: [-4, -1, 0, 0.5, 1, 2, 5, 10],
    holds: (n) => n + 2 === n,
    tells: (n) => `${show(n)} + 2 = ${show(n + 2)}, which is not ${show(n)}.`,
    because:
      "The reason: adding 2 always moves you 2 places to the right on the number line. You never stay where you were.",
    nudge: "Try a few more numbers. Does it work for any of them?",
  },
];

/** What students might say for a claim, and whether it proves it. */
export const ARGUMENTS: readonly {
  claim: string;
  says: string;
  proves: boolean;
  /** What goes wrong, if it doesn't prove it. */
  flaw?: FlawKind;
  because: string;
  nudge: string;
}[] = [
  {
    claim: "Odd + odd is always even.",
    says: "3 + 5 = 8, 7 + 9 = 16 and 11 + 13 = 24. Those are all even, so it's always even.",
    proves: false,
    flaw: "examples",
    because:
      "It checks three sums, and there are too many to check them all. The dots on a circle fit a pattern five times, and then broke it.",
    nudge: "How many sums did they check? How many are there?",
  },
  {
    claim: "Odd + odd is always even.",
    says: "Every odd number is pairs with 1 left over. The 2 leftovers make one more pair, so nothing is left over.",
    proves: true,
    because: "It uses only what odd means, so it covers every odd number at once.",
    nudge: "Is there any odd number that this doesn't cover?",
  },
  {
    claim: "Odd + odd is always even.",
    says: "It's even because when you add two odd numbers, you always get an even number.",
    proves: false,
    flaw: "circular",
    because: "The reason is the claim again in other words. Someone who doubts the claim would doubt the reason too.",
    nudge: "Compare the reason with the claim. Does it tell you anything new?",
  },
  {
    claim: "Odd + odd is always even.",
    says: "It's even because you can add two numbers in either order.",
    proves: false,
    flaw: "unfit",
    because:
      "You can add in either order, but that's also true for odd + even, which is odd. So it can't be the reason.",
    nudge: "It's true that the order doesn't matter. Does that tell you the total is even?",
  },
  {
    claim: "Odd + odd is always even.",
    says: "It's even because adding any two numbers gives an even number.",
    proves: false,
    flaw: "untrue",
    because:
      "The reason isn't always true: 2 + 3 = 5, which is odd. A false reason can't prove anything, even a true claim.",
    nudge: "Try the reason by itself. Can you find two numbers that break it?",
  },
  {
    claim: "Odd + odd is always even.",
    says: "Every odd number is pairs with 1 left over. So the total is even.",
    proves: false,
    flaw: "skipped",
    because:
      "Both sentences are true, but a step is missing between them: the 2 leftovers make a pair. Without it, nobody can see why the total is even.",
    nudge: "What happens to the leftovers? Does the student say?",
  },
  {
    claim: "“A prime number plus 2 is always prime” is false.",
    says: "7 is prime, but 7 + 2 = 9, and 9 = 3 × 3.",
    proves: true,
    because:
      "To show that something is not always true, one example is enough. To show that it is always true, you need a reason.",
    nudge: "If something is always true, can it fail even once?",
  },
];

export const TRIANGLE_WALK: readonly WalkStep[] = [
  {
    prompt: "Why does this work for every triangle, not only the ones you tried?",
    options: [
      {
        label: "You can draw that line through the top of any triangle",
        correct: true,
        feedback: "Yes! None of the steps depends on the triangle's shape.",
      },
      {
        label: "You tried enough triangles",
        correct: false,
        feedback: "Is there a number of triangles that would be enough?",
      },
      {
        label: "The bottom side is flat",
        correct: false,
        feedback: "You can turn any triangle so that one side is flat. What do the steps use?",
      },
    ],
    why: "The steps use only alternate angles and a straight line, and every triangle has those.",
  },
  {
    prompt: "Cut a shape with four sides from corner to corner, into two triangles. What do its angles add up to?",
    options: [
      { label: "180°", correct: false, feedback: "That's one triangle. How many are there?" },
      { label: "360°", correct: true, feedback: "Yes! Two triangles, with 180° each." },
      { label: "It depends on the shape", correct: false, feedback: "Does a triangle's total depend on its shape?" },
    ],
    why: "The two triangles' angles together make up the shape's four angles, so the total is 180° + 180°. That's a new fact, built on the one you just proved.",
  },
];
