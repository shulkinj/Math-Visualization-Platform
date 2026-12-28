/** A board of squares, numbered from 0 along each row in turn. */
export interface Squares {
  cols: number;
  /** How many squares. The last row can be short. */
  count: number;
  /** Squares to jump over, such as the blank ones in a crossword. */
  skip?: (square: number) => boolean;
}

const ARROWS: Record<string, [across: number, down: number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

export const isArrow = (key: string) => Object.hasOwn(ARROWS, key);

/** The square an arrow key leads to, or the same one at the edge of the board. */
export function squareAfter(from: number, key: string, { cols, count, skip }: Squares): number {
  if (!isArrow(key)) return from;
  const [across, down] = ARROWS[key];
  let [col, row] = [from % cols, Math.floor(from / cols)];
  for (;;) {
    col += across;
    row += down;
    const to = row * cols + col;
    if (col < 0 || col >= cols || to < 0 || to >= count) return from;
    if (!skip?.(to)) return to;
  }
}

/** The first square that isn't skipped, or 0. */
export function firstSquare({ count, skip }: Squares): number {
  for (let i = 0; i < count; i++) if (!skip?.(i)) return i;
  return 0;
}
