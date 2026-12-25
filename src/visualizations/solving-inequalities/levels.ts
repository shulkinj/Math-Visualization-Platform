/** Built-in puzzles, roughly in order of difficulty. The last two have a surprise. */
export const LEVELS: { eq: string; note: string }[] = [
  { eq: "x + 4 < 9", note: "Just like an equation… so far." },
  { eq: "3x >= 15", note: "x is being multiplied." },
  { eq: "-2x < 10", note: "Watch the sign." },
  { eq: "2x - 5 > 7", note: "Two layers to peel off." },
  { eq: "7 - 3x <= 1", note: "Is that 3 positive or negative?" },
  { eq: "x/3 + 2 < 4", note: "There's a fraction." },
  { eq: "2x + 11 > 5x - 4", note: "x on both sides. Can you avoid dividing by a negative?" },
  { eq: "-2(x + 3) >= 8", note: "Distribute first, or divide first?" },
  { eq: "4 - 2x > 3(x - 2)", note: "Everything at once." },
  { eq: "3(x + 1) < 3x + 5", note: "Something strange happens…" },
  { eq: "2(x - 1) + 4 > 2x + 2", note: "Something even stranger…" },
];
