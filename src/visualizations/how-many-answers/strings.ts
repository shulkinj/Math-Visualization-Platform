/**
 * Every word this activity puts on screen. The agreed order, and the names for things, appear only in `agreement`:
 * until then, students are finding out for themselves why anyone would need one.
 */
export const S = {
  params: {
    mode: "Activity",
    modes: { play: "Find the answers", make: "Make one yourself" },
    expression: "Expression",
    expressionHint: "Up to 5 whole numbers, with + - * / ^ and parentheses. Use 2 or 3 as a power.",
    showCount: "Say how many answers there are",
    offerAgreement: "Offer “So which one is right?” at the end",
  },
  puzzle: (n: number) => `Puzzle ${n}`,
  puzzles: "Puzzles",
  makeTab: "Make one",

  question: "How many different answers can you get?",
  count: (n: number) => `There ${n === 1 ? "is 1 answer" : `are ${n} different answers`} to find.`,
  howTo: "Tap any sign to work it out with the numbers beside it. Nobody says where to start.",
  goOn: "Keep going until one number is left.",
  blocked: "Something in between has to be worked out first.",
  zero: "That would divide by zero, so it doesn't lead anywhere.",
  doIt: (text: string) => `Work out ${text}`,
  now: (text: string) => `Now: ${text}`,

  fresh: (a: string) => `${a}. That's a new answer!`,
  otherWay: (a: string) => `${a} again, but you got there a different way.`,
  same: (a: string) => `${a}, the same way as before.`,
  again: "Try another order",
  undo: "Undo",
  restart: "Start over",

  found: "Answers so far",
  none: "Nothing yet.",
  all: "I think that's all of them",
  notAll: "There's at least one more answer to find.",
  one: "Just one answer, whatever you do. Why doesn't the order matter here?",
  complete: (n: number) => `Yes, that's all ${n}. How could you convince someone there isn't another?`,
  luck: (a: string) => `You found ${a} more than one way. Is that luck?`,
  next: "Next puzzle",

  which: "So which one is right?",
  agreement: {
    title: "All of them, until people agree on an order.",
    why: "Someone else needs to read what you write and get your answer. So people settled on one order:",
    order: ["what's inside parentheses", "powers", "× and ÷, from left to right", "+ and −, from left to right"],
    here: (text: string, a: string) => `With that agreement, ${text} means ${a}.`,
    others: "To mean any of the others, add parentheses. They say “do this part first.”",
    name: "This is called the order of operations. It's a choice people made. Would you have chosen the same one?",
    close: "Close",
  },

  make: {
    range: (least: number, most: number) => `Numbers here go from ${least} to ${most}.`,
    title: "Make a puzzle for someone.",
    ideas: "Can you make one…",
    challenges: [
      "where the order never matters?",
      "with a − or a ÷ where the order never matters?",
      "with five different answers?",
      "where one of the answers is 0?",
    ],
    number: (n: number) => `Number ${n}`,
    sign: (n: number, sign: string) => `Sign ${n}: ${sign}. Tap to change it`,
    more: "more",
    less: "less",
    play: "Play it",
    locked: "This link is locked, so it can't be played here.",
  },

  broken: (error: string) => `This expression can't be used. ${error}`,

  practice: {
    ask: "Work this out in the agreed order. Tap the sign to do next.",
    done: (text: string, a: string) => `${text} = ${a}`,
  },
};
