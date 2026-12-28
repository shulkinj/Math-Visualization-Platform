import { useRef, useState, type KeyboardEvent } from "react";
import { firstSquare, isArrow, squareAfter, type Squares } from "../../core/puzzles";

/**
 * Moves between the squares of a board with the arrow keys. The Tab key reaches the board once, not every square.
 * Spread `squareProps(i)` onto square i, which must be a button. The arrows then work beside its own Enter and Space.
 */
export function useSquares(board: Squares) {
  const [last, setLast] = useState<number | null>(null);
  const nodes = useRef(new Map<number, HTMLElement | SVGElement>());
  // The board may have changed since then.
  const usable = last !== null && last < board.count && !board.skip?.(last);
  const at = usable ? last : firstSquare(board);
  const squareProps = (i: number) => ({
    ref: (el: HTMLElement | SVGElement | null) => {
      if (el) nodes.current.set(i, el);
      else nodes.current.delete(i);
    },
    tabIndex: i === at ? 0 : -1,
    onFocus: () => setLast(i),
    onKeyDown: (e: KeyboardEvent) => {
      if (!isArrow(e.key) || e.altKey || e.ctrlKey || e.metaKey) return;
      e.preventDefault(); // or the page would scroll
      nodes.current.get(squareAfter(i, e.key, board))?.focus();
    },
  });
  return { at, squareProps };
}
