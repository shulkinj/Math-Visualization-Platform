/**
 * Every word Flip Quest puts on screen. To translate it, copy this object, translate the values,
 * and swap it in here; no component needs to change. Keep the reading level around grade 8.
 */
import { MONEY_NAMES } from "../../components/numberline";
import { caption, CLAIMS, type Answer, type ClaimId, type MachineKind, type Op } from "../../core/numberline";

const [A, B] = MONEY_NAMES;
/** A number with a real minus sign. */
const num = (v: number) => String(Math.round(v * 100) / 100).replace("-", "−");
const signed = (v: number) => (v < 0 ? `(${num(v)})` : num(v));

export const S = {
  params: {
    mode: "Activity",
    modes: {
      quest: "Quest (5 levels)",
      predict: "Predict",
      claims: "Break the claims",
      mystery: "Mystery machines",
      ray: "Solve with rays",
      puzzle: "One puzzle",
    },
    level: "Quest level",
    seed: "Seed",
    seedHint: "The same seed gives everyone the same questions and the same completion code.",
    freeNav: "Open every quest level",
    moneyView: "Show numbers as money",
    showWhy: "Explain why after each move",
    predictGoal: "Right answers in a row to win",
    a: "Puzzle: first number (a)",
    b: "Puzzle: second number (b)",
    k: "Puzzle: k",
    op: "Puzzle: operation",
    opHint: "a, b, k and the operation are only used by “One puzzle”.",
  },
  ops: { multiply: "Multiply by k", divide: "Divide by k", add: "Add k" } satisfies Record<Op, string>,
  opNames: { multiply: "× k", divide: "÷ k", add: "+ k" } satisfies Record<Op, string>,
  bigger: "bigger →",
  names: [A, B] as const,
  offEdge: "A point went off the edge of the line. The symbols still tell you what happened.",
  next: "Next",
  goOn: "Continue",
  again: "Try again",
  less: "less",
  /** A control at its end. */
  range: (min: number, max: number) => `This goes from ${String(min).replace("-", "−")} to ${max}.`,
  more: "more",

  money: {
    legend: (a: string, b: string) => `${A} has ${a}. ${B} has ${b}. One step is $10, and below $0 means owing money.`,
    why: (op: Op, k: number) => {
      if (op === "add") return "Everyone gets or pays the same amount, so whoever had more still has more.";
      if (k === 0) return op === "divide" ? "You can't divide by 0." : "Both end up with $0, so nobody has more.";
      return k > 0
        ? "Every balance is scaled the same way, so whoever had more still has more."
        : "What you have becomes what you owe, and what you owe becomes what you have. The order reverses.";
    },
  },
  why: caption,

  predict: {
    ask: "What will happen to the symbol? Choose before anything moves.",
    choices: {
      same: "Stays the same",
      flip: "Reverses",
      equal: "Becomes =",
    } satisfies Record<Answer, string>,
    outcome: {
      same: "The symbol stayed the same.",
      flip: "The symbol reversed.",
      equal: "The two numbers became equal.",
    } satisfies Record<Answer, string>,
    right: "Correct.",
    wrong: "Not this time.",
    streak: (n: number, goal: number) => `Streak ${n} of ${goal}.`,
    streakLabel: "Streak",
    reset: "Your streak starts again at 0.",
    won: (goal: number) => `${goal} in a row!`,
    keepGoing: "Keep going",
  },

  rule: {
    ask: "You've seen a lot of moves now. Which rule fits everything you saw?",
    options: [
      { id: "negative", text: "Multiplying or dividing by a negative number reverses the order." },
      { id: "any", text: "Multiplying by any number reverses the order." },
      { id: "add", text: "Adding a negative number reverses the order." },
      { id: "minus-one", text: "Only multiplying by −1 reverses the order." },
    ],
    correct: "negative",
    right: "Yes. That rule fits every move you've seen.",
    wrong: {
      any: "Think back to level 1. What did multiplying by 2 do to the order?",
      add: "Adding slides both numbers the same way. Could one of them pass the other?",
      "minus-one": "What about the times you multiplied or divided by −2 or −3?",
    } as Record<string, string>,
  },

  claims: {
    count: (i: number, n: number) => `Claim ${i} of ${n}`,
    ask: "This claim is false. Find numbers that break it.",
    text: Object.fromEntries(CLAIMS.map((c) => [c.id, c.text])) as Record<ClaimId, string>,
    broken: "BROKEN",
    found: "You broke it!",
    evidence: {
      "multiply-bigger": "At least one number didn't get bigger.",
      "add-negative": "You added a negative number, and the order didn't reverse.",
      "multiply-zero": "Both numbers landed on 0. The order is gone.",
      "divide-never": "You divided, and the order reversed.",
    } satisfies Record<ClaimId, string>,
    notAbout: {
      "multiply-bigger": "This claim is about multiplying. Set the operation to × k.",
      "add-negative": "This claim is about adding a negative number. Set the operation to + k, and make k negative.",
      "multiply-zero": "This claim is about multiplying by 0. Set the operation to × k, and make k 0.",
      "divide-never": "This claim is about dividing. Set the operation to ÷ k.",
    } satisfies Record<ClaimId, string>,
    sameNumbers: "Use two different numbers, so there's an order to watch.",
    divideByZero: "You can't divide by 0. Pick another k.",
    holds: "The claim is right about these numbers. Keep looking.",
    almost: "Wait. Look at this one…",
    next: "Next claim",
    allBroken: "Every claim is broken. One counterexample is all it takes.",
    restart: "Start over",
    operation: "Operation",
  },

  mystery: {
    count: (i: number, n: number) => `Machine ${i} of ${n}`,
    ask: "This machine moves every number by a secret rule. Drag the dot to choose a number, then ask.",
    askButton: "Ask the machine",
    moveLeft: "Move the dot left",
    moveRight: "Move the dot right",
    probes: (used: number, limit: number | null, par: number) =>
      `Asked ${used}${limit ? ` of ${limit}` : ""} (it can be done in ${par})`,
    tableIn: "In",
    tableOut: "Out",
    classify: "What does it do to the whole line?",
    kinds: { slide: "Slides it", stretch: "Stretches or shrinks it", spin: "Flips it over" } satisfies Record<
      MachineKind,
      string
    >,
    needTwo: "Ask about two numbers before you decide.",
    ready: "Ask again, or decide.",
    noMore: "No questions left. What does your table tell you?",
    repeat: "You already asked about that number. Try a different one.",
    answer: (x: number, y: number) => `${num(x)} went in, ${num(y)} came out.`,
    right: {
      slide: "Correct: it slides. Both numbers moved the same distance the same way.",
      stretch: "Correct: it stretches or shrinks. The gap changed, but the order didn't.",
      spin: "Correct: it flips. The bigger number going in came out smaller.",
    } satisfies Record<MachineKind, string>,
    wrong:
      "That doesn't match your table. Did the gap between the numbers change? Did their order? Here's a new machine to try.",
    newMachine: "Try a new machine",
    next: "Next machine",
    done: "All 3 machines worked out!",
    newRound: "New round",
  },

  ray: {
    problem: (i: number) => `Problem ${i}`,
    ask: "Get x by itself. Every move does the same thing to both sides.",
    lineShows: "The line shows the value of",
    number: "Number",
    moves: { add: "Add", subtract: "Subtract", multiply: "Multiply by", divide: "Divide by" },
    kept: "The ray kept its direction.",
    reversed: "The ray swung through 0 and now points the other way, so the symbol reversed.",
    zero: {
      multiply: "Multiplying by 0 squashes every number onto 0. You'd lose the whole problem.",
      divide: "You can't divide by 0.",
      add: "Adding 0 changes nothing. Pick another number.",
    } satisfies Record<Op, string>,
    one: "That changes nothing. Pick another number.",
    tooFar: "That sends the end of the ray off the line. Try a different number.",
    solved: "Solved!",
    undo: "Undo",
    restart: "Restart",
    hint: "Hint",
    hintFor: {
      add: (k: number) =>
        `Something is being ${k < 0 ? "added to" : "taken away from"} the x part. How can you undo it?`,
      multiply: () => "The x part is being divided. What undoes dividing?",
      divide: () => "x is being multiplied. What undoes multiplying?",
    } satisfies Record<Op, (k: number) => string>,
    next: "Next problem",
    first: "Back to problem 1",
  },

  quest: {
    levels: ["Stretch", "Mirror", "The zero trap", "Slide vs. spin", "Boss"],
    level: (i: number) => `Level ${i}`,
    locked: (i: number) => `Finish level ${i - 1} to open level ${i}`,
    goals: (goal: number) => [
      `Predict ${goal} in a row.`,
      `Now k can be negative. Predict ${goal} in a row, then name the rule.`,
      "Break two claims that sound true.",
      "Work out 3 mystery machines, then break one more claim.",
      "Solve an inequality, then find the mistake in someone's answer.",
    ],
    complete: (i: number) => `Level ${i} complete!`,
    learned: [
      "Positive numbers stretch or shrink the line. The order stays.",
      "A negative number flips the line over 0. The order reverses.",
      "Multiplying by 0 puts everything in one place. The order is gone.",
      "Sliding keeps the order, even when you slide by a negative number. Flipping reverses it.",
      "You can check any answer by testing a number.",
    ],
    nextLevel: "Next level",
    replay: "Play this level again",
    finished: "You finished Flip Quest!",
    codeIs: "Show your teacher this code:",
    teacherCode: (seed: number) => `Only you see this. Completion code for seed ${seed}:`,
  },

  boss: {
    ask: "Another student solved the same problem and wrote",
    find: "Drag the dot to find a number where that answer and the original disagree.",
    student: "Student's answer says:",
    original: "Original says:",
    yes: "yes",
    no: "no",
    agree: (x: number) => `At ${num(x)} they agree. Try another number.`,
    disagree: (x: number, left: number, works: boolean) =>
      `They disagree at ${num(x)}: −2 × ${signed(x)} + 1 = ${num(left)}, which ${works ? "is" : "is not"} less than 9.`,
    fix: "Which symbol makes the answer right?",
    wrongSymbol: {
      "<": "That's what the student wrote. Test the number you found.",
      "\\le": "This still includes the number you found. Test it.",
      "\\ge": "Close. Does exactly −4 work? −2 × (−4) + 1 = 9, and 9 is not less than 9.",
    } as Record<string, string>,
    confirm: "Yes. Dividing both sides by −2 flips the ray through 0, so < becomes >.",
    symbolNames: { "<": "is less than", ">": "is greater than", "\\le": "is at most", "\\ge": "is at least" } as Record<
      string,
      string
    >,
  },

  puzzle: {
    teacher:
      "Teachers: set a, b, k and the operation in Controls. Then lock them in the Share panel and add a prompt, such as “Will the symbol flip?”",
    impossible: "This puzzle can't be played: you can't divide by 0. Change k or the operation.",
    startsEqual: "These numbers start out equal, so there's no order to reverse. Pick two different numbers.",
  },
};
