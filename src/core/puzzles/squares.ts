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

/**
 * The square an arrow key leads to: the next one straight ahead, jumping over blanks. A board with blanks may have
 * nothing straight ahead. Left and right then carry on along the rows, like reading, so that every square can be
 * reached, and up and down go to the nearest square past there. At the end, it's the same square.
 */
export function squareAfter(from: number, key: string, { cols, count, skip }: Squares): number {
  if (!isArrow(key)) return from;
  const [across, down] = ARROWS[key];
  const [col, row] = [from % cols, Math.floor(from / cols)];
  const usable = (to: number) => to >= 0 && to < count && !skip?.(to);

  for (
    let [c, r] = [col + across, row + down];
    c >= 0 && c < cols && r >= 0 && r * cols < count;
    c += across, r += down
  )
    if (usable(r * cols + c)) return r * cols + c;
  // With no blanks, that was the edge.
  if (!skip) return from;

  if (across) {
    for (let to = from + across; to >= 0 && to < count; to += across) if (usable(to)) return to;
    return from;
  }
  for (let r = row + down; r >= 0 && r * cols < count; r += down)
    for (let aside = 1; aside < cols; aside++)
      for (const c of [col - aside, col + aside]) if (c >= 0 && c < cols && usable(r * cols + c)) return r * cols + c;
  return from;
}

/** The first square that isn't skipped, or 0. */
export function firstSquare({ count, skip }: Squares): number {
  for (let i = 0; i < count; i++) if (!skip?.(i)) return i;
  return 0;
}
