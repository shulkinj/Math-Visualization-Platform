/** Built-in puzzles, roughly in order of difficulty. The last two have a surprise. */
export const LEVELS: { eq: string; note: string }[] = [
  { eq: "x + 5 = 12", note: "One step… or is it two?" },
  { eq: "3x = 21", note: "x is being multiplied." },
  { eq: "2x + 3 = 11", note: "Two layers to peel off." },
  { eq: "x/3 + 2 = 6", note: "There's a fraction. Is there more than one way in?" },
  { eq: "5x - 4 = 2x + 8", note: "x on both sides." },
  { eq: "2(x + 3) = 14", note: "Distribute first, or divide first?" },
  { eq: "(x + 4)/2 = x - 1", note: "A fraction around a group." },
  { eq: "4 - 2x = 3(x - 2)", note: "Everything at once." },
  { eq: "3(x + 1) = 3x + 5", note: "Something strange happens…" },
  { eq: "2(x - 1) + 4 = 2x + 2", note: "Something even stranger…" },
];
