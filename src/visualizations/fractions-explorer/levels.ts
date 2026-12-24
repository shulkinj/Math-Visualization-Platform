export type Topic = "add" | "mul" | "reduce" | "div";

export interface Level {
  problem: string;
  note: string;
}

/** Built-in puzzles for each tab, easiest first. */
export const LEVELS: Record<Topic, Level[]> = {
  add: [
    { problem: "1/4 + 2/4", note: "Same-size pieces: just count them." },
    { problem: "1/2 + 1/4", note: "Make the halves into quarters." },
    { problem: "1/2 + 1/3", note: "Neither fits the other: split both." },
    { problem: "2/3 + 1/4", note: "Find a size both can be cut into." },
    { problem: "3/4 + 1/6", note: "Is there a size smaller than 24ths that works?" },
    { problem: "5/6 - 1/3", note: "Taking away works the same way." },
    { problem: "3/4 + 2/3", note: "This one is more than a whole." },
    { problem: "7/8 - 1/2", note: "Then simplify the answer." },
  ],
  mul: [
    { problem: "1/2 × 1/3", note: "Half of a third." },
    { problem: "1/2 × 3/4", note: "Half of three quarters." },
    { problem: "2/3 × 3/4", note: "Then simplify the answer." },
    { problem: "3/5 × 2/3", note: "Count the green pieces." },
    { problem: "3/4 × 2/5", note: "Is there a shortcut for counting?" },
    { problem: "5/6 × 3/4", note: "Lots of small pieces." },
  ],
  reduce: [
    { problem: "2/4", note: "Group the pieces in pairs." },
    { problem: "6/8", note: "Which groups fit the shading?" },
    { problem: "4/6", note: "Can you do it in one move?" },
    { problem: "9/12", note: "Try groups of 3." },
    { problem: "8/12", note: "The biggest group that fits wins." },
    { problem: "12/18", note: "Can you do it in one move?" },
    { problem: "15/20", note: "Groups of 5?" },
  ],
  div: [
    { problem: "1 ÷ 1/4", note: "How many quarters fit in one whole?" },
    { problem: "3/4 ÷ 1/4", note: "How many quarters fit in three quarters?" },
    { problem: "2 ÷ 2/3", note: "Cut the wholes into thirds first." },
    { problem: "3/4 ÷ 1/2", note: "This one doesn't fit evenly." },
    { problem: "2/3 ÷ 1/6", note: "Make the pieces the same size." },
    { problem: "5/6 ÷ 1/3", note: "What's left over?" },
    { problem: "1/2 ÷ 3/4", note: "Less than one fits!" },
  ],
};

export const TOPICS: { id: Topic; label: string }[] = [
  { id: "add", label: "Add & subtract" },
  { id: "mul", label: "Multiply" },
  { id: "reduce", label: "Simplify" },
  { id: "div", label: "Divide" },
];
