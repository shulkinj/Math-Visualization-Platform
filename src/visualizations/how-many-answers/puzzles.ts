/** Built-in puzzles. The first is the question; each of the others has its own surprise. */
export const PUZZLES = [
  "2 + 3 × 4 − 1",
  "10 − 5 − 2", // only minus signs, and still two answers
  "1 + 2 + 3 + 4", // five ways, one answer
  "2 × 3 + 4 × 5", // two ways to the same answer that look nothing alike
  "2 × 3²",
  "−3² + 4",
] as const;
