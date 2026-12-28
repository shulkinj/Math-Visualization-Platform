import { useState } from "react";
import { emptyOf, fillIn, startOf, type Crossing, type Filled } from "./logic";

/** What's in the squares, and the empty square the next number goes in. */
export function useNumbers(
  grid: Crossing,
  { start, onChange }: { start?: readonly number[]; onChange?: (cell: number) => void } = {},
) {
  const [filled, setFilled] = useState<Filled>(() => (start ? fillIn(grid, start) : startOf(grid)));
  const mine = emptyOf(grid);
  const [at, setAt] = useState(mine[0]);
  return {
    filled,
    /** The squares the student fills in. */
    mine,
    at,
    select: setAt,
    /** Fills the chosen square, or empties it. One that was empty hands over to the next empty one. */
    put: (n: number | null) => {
      const next = filled.map((m, cell) => (cell === at ? n : m));
      setFilled(next);
      onChange?.(at);
      if (n === null || filled[at] !== null) return;
      const from = mine.indexOf(at);
      const empty = [...mine.slice(from), ...mine.slice(0, from)].find((cell) => next[cell] === null);
      if (empty !== undefined) setAt(empty);
    },
    restart: () => {
      setFilled(startOf(grid));
      setAt(mine[0]);
    },
  };
}
export type NumbersState = ReturnType<typeof useNumbers>;
