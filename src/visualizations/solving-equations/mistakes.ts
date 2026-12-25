import type { MistakeWords } from "../../core/practice";

export interface EquationMistake extends MistakeWords {
  /** As a choice in "Spot the mistake". Left out for errors that aren't a wrong step. */
  name?: string;
}

/** Wrong steps. slips.ts makes each one happen. To add one, name it here and make it there. */
export const WRONG_STEPS = {
  "distributed-to-first-term-only": {
    name: "Multiplied only the first term in the parentheses",
    teacher: "Multiplied only the first term in the parentheses",
    student: "What does the number in front of the parentheses multiply?",
  },
  "lost-negative-when-distributing": {
    name: "Got a sign wrong when distributing a negative",
    teacher: "Sign error when distributing a negative",
    student: "The negative multiplies every term in the parentheses. What sign does each one get?",
  },
  "sign-not-changed": {
    name: "Moved a term across without changing its sign",
    teacher: "Moved a term across without changing its sign",
    student: "Moving a term is really adding or subtracting it on both sides. What happens to its sign?",
  },
  "one-side-only": {
    name: "Did something to only one side",
    teacher: "Did an operation to only one side",
    student: "Did the same thing happen to both sides?",
  },
  "multiplied-like-terms": {
    name: "Multiplied like terms instead of adding them",
    teacher: "Multiplied like terms instead of adding",
    student: "3x + 2x means 3 x's and 2 more x's. How many is that?",
  },
  "combined-unlike-terms": {
    name: "Combined an x-term with a plain number",
    teacher: "Combined unlike terms",
    student: "Can you add x's to plain numbers?",
  },
  "ignored-minus-when-combining": {
    name: "Ignored a minus sign when combining",
    teacher: "Ignored a minus sign when combining",
    student: "The sign in front of a term belongs to it. Look at the signs again.",
  },
  "subtracted-instead-of-dividing": {
    name: "Subtracted the number in front of x instead of dividing",
    teacher: "Subtracted the number in front of x instead of dividing",
    student: "x is being multiplied. What undoes multiplying?",
  },
  "repeated-instead-of-undoing": {
    name: "Repeated an operation instead of undoing it",
    teacher: "Used the same operation instead of its opposite",
    student: "What is happening to x? Which operation undoes that?",
  },
  "scaled-part-of-a-side": {
    name: "Divided or multiplied only part of a side",
    teacher: "Divided or multiplied only part of a side",
    student: "Multiplying or dividing a side changes every term on it. Was any term left out?",
  },
  "dropped-negative": {
    name: "Dropped the negative when getting x alone",
    teacher: "Dropped the negative when getting x alone",
    student: "Is the number in front of x negative? What does dividing by a negative do?",
  },
} as const satisfies Record<string, EquationMistake & { name: string }>;

export type WrongStep = keyof typeof WRONG_STEPS;

export const MISTAKES: Record<string, EquationMistake> = {
  ...WRONG_STEPS,
  "undid-the-wrong-way": {
    teacher: "Chose a first step that doesn't undo anything",
    student: "What is being done to x? Pick the step that undoes it.",
  },
  "misread-a-solution": {
    teacher: "Unsure how to check a solution",
    student: "A solution makes the first equation true. Put your number in for x and work out each side.",
  },
  "mixed-up-none-and-every": {
    teacher: "Mixed up “no solution” and “every number works”",
    student: "Look at what's left. Is it true or false?",
  },
  "gave-a-number-when-x-cancels": {
    teacher: "Gave a number when the x's cancel out",
    student: "There's no x left to find. Is what's left true or false?",
  },
  "picked-a-correct-step": {
    teacher: "Picked a correct step as the mistake",
    student: "That step is fine. Check each step: does it keep both sides equal?",
  },
  "misnamed-the-mistake": {
    teacher: "Found the wrong step, but not what went wrong",
    student: "You found the right step. Look again at what changed.",
  },
  "not-the-shortest-path": {
    teacher: "Solved it, but not in the fewest moves",
    student: "You solved it, but there's a shorter way. Start over and look for a move that does more at once.",
  },
};
