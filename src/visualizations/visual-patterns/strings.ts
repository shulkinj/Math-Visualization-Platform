/**
 * Every word this module puts on screen. To translate it, copy this object and swap it in; no component changes.
 *
 * Students meet the ideas before the names for them, so algebra vocabulary may appear ONLY in `naming`.
 * strings.test.ts fails if one of those words turns up anywhere else.
 */
import { issueMessage, PATTERNS, words, type PatternProblem } from "../../core/patterns";

const KINDS: Record<string, string> = { k1: "blue", k2: "gold", k3: "teal", k4: "pink", k5: "purple" };
const kindName = (id: string) => KINDS[id] ?? id;

export const strings = {
  params: {
    mode: "Activity",
    modes: { solve: "Solve a pattern", make: "Make one yourself" },
    pattern: "Pattern",
    patterns: {
      arms: PATTERNS.arms.title,
      ring: PATTERNS.ring.title,
      rectangle: PATTERNS.rectangle.title,
      custom: "My own pattern",
    },
    custom: "My own pattern, as a code",
    customHint: "“Use as puzzle” in “Make one yourself” fills this in.",
    figureToAsk: "Figure to ask about",
    showWords: "Describe the groups in words",
    symbols: "Write the rule with n",
    symbolOptions: { "on request": "When the student asks", always: "Always", hidden: "Never" },
    revealWhy: "Offer “Why?” when two ways agree",
  },

  kindName,
  figure: (n: number) => `Figure ${n}`,
  dot: (col: number, row: number, kinds: string[]) =>
    `Dot, column ${col}, row ${row}${kinds.length ? `, in a ${kinds.map(kindName).join(" and a ")} group` : ""}`,

  solve: {
    question: (n: string) => `How many dots are in figure ${n}?`,
    dontCount: "Don't count. Circle groups to show how you see it.",
    answerLabel: (n: string) => `Dots in figure ${n}`,
    check: "Check",
    right: "Yes! How did you see it? Circle your groups.",
    wrong: "Not yet. What stays the same? What changes?",
    notANumber: "Type a whole number.",
    broken: "This pattern isn't ready to solve yet.",
    fix: "Make a pattern",
  },

  tools: {
    label: "Circling tools",
    colors: "Group color",
    circle: "Circle",
    remove: "Delete group",
    undo: "Undo",
    redo: "Redo",
    clear: "Clear",
    help: "Tap dots or drag a box around them, then press Circle. Same color means the same kind of group.",
    keys: "Keyboard: arrows move, Space picks a dot, Enter circles, Tab goes to the next figure.",
  },

  result: {
    label: "Your groups",
    issue: issueMessage,
    words,
    nIs: "$n$ is the figure number.",
    value: (figure: string, value: string) => `Figure ${figure} by your groups: ${value}`,
    save: "Save this way",
    saved: "Saved",
    write: "Write it with $n$",
  },

  ways: {
    title: "My ways",
    defaultName: (i: number) => `Way ${i}`,
    classmateName: "A classmate's way",
    nameLabel: "Name of this way",
    show: "Show on the board",
    remove: "Delete",
    another: "Can you see it another way?",
    startOver: "Clear the board and try another way",
    classmate: "See a classmate's way",
    reflect: "Which way would be easiest for figure 1,000,000?",
    writeBoth: "Write two of your ways with $n$ to put them side by side.",
    make: "Make your own pattern",
  },

  classmate: {
    title: "A classmate circled it like this. How did they see it?",
    add: "Add to my ways",
    added: "Added to my ways",
    next: "Another classmate",
    close: "Close",
  },

  compare: {
    title: (n: string) =>
      `Different groups, different-looking rules, and the same answer for figure ${n}. Is that a coincidence?`,
    figureInput: "Try any figure number",
    pick: (side: number) => `Way to compare, number ${side}`,
    partWays:
      "Some of your ways match in these four figures but give different answers later on. How could you decide which one keeps the pattern going?",
    why: "Why?",
    think: "What do the two have in common? Talk with a partner.",
    steps: "Show it step by step",
    stepNames: { start: "as you saw it", open: "opened up", end: "same kinds of pieces put together" },
    name: "Name it",
  },

  make: {
    title: "Make a pattern that grows.",
    help: "Click to add or remove a dot, or drag to draw. Keep the way it grows the same each time.",
    spot: (col: number, row: number) => `Column ${col}, row ${row}`,
    copy: "Copy to next figure",
    clear: "Clear",
    counts: "Dots",
    changes: "Change",
    changesOfChanges: "Change in the change",
    verdict: {
      constant: "no growth: every figure has the same number of dots",
      linear: "steady growth",
      quadratic: "the growth itself grows steadily",
      none: "no simple pattern yet",
      runsOut: "it shrinks, so it runs out of dots before long. Try one that grows.",
    },
    problem: (p: PatternProblem) => {
      switch (p.code) {
        case "empty":
          return `Figure ${p.figure} needs at least one dot.`;
        case "too-many":
          return `Figure ${p.figure} has more than 40 dots. Try a smaller one.`;
        default:
          return "Something in this pattern can't be read. Clear it and try again.";
      }
    },
    gate: "Solve it yourself first.",
    right: "Yes! Your pattern is ready.",
    wrong: "Not yet. Look at how the number of dots changes.",
    use: "Use as puzzle",
    locked: "This link is locked, so it can't be turned into a puzzle here.",
    teacher:
      "To share: press “Use as puzzle”, then in the Share panel lock everything and add a prompt like “Find two different ways to see it.”",
  },

  naming: {
    title: "What mathematicians call these",
    variable: "The letter $n$ can stand for any figure number. A letter like that is a **variable**.",
    expression: (a: string, b: string) => `Rules like $${a}$ and $${b}$ are **expressions**.`,
    term: "The pieces that get added are **terms**.",
    equivalent: "The two rules give the same value for every $n$, so they are **equivalent expressions**.",
    distributive: "Opening up the parentheses uses the **distributive property**.",
  },
};
