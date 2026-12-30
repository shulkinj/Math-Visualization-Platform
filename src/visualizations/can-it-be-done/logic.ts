/* The three kinds of puzzle, and a solver for each that tries every possibility. No React, no words. */

/** Two people joined, or the two squares under a domino. */
export type Pair = readonly [number, number];

/* ---- pairing people up ---- */

/** Joins people so that person i is in exactly `wants[i]` pairs, nobody twice with the same person. Null if no way works. */
export function joinUp(wants: readonly number[]): Pair[] | null {
  const left = [...wants];
  const pairs: Pair[] = [];
  /** Finishes person `a`, choosing partners from `b` on. Everyone before `a` is finished. */
  const go = (a: number, b: number): boolean => {
    if (a === left.length) return true;
    if (left[a] === 0) return go(a + 1, a + 2);
    if (left[a] > left.length - b) return false;
    if (left[b] > 0) {
      left[a]--;
      left[b]--;
      pairs.push([a, b]);
      if (go(a, b + 1)) return true;
      pairs.pop();
      left[a]++;
      left[b]++;
    }
    return go(a, b + 1);
  };
  return go(0, 1) ? pairs : null;
}

export const total = (numbers: readonly number[]) => numbers.reduce((sum, n) => sum + n, 0);
/** How many pairs each person is in. */
export const countsIn = (people: number, pairs: readonly Pair[]): number[] =>
  Array.from({ length: people }, (_, i) => pairs.filter((p) => p.includes(i)).length);

/** An odd total is all that's wrong: with one number changed by 1, it could be done. */
export const onlyOdd = (wants: readonly number[]): boolean =>
  total(wants) % 2 === 1 &&
  wants.some((_, i) =>
    [-1, 1].some((by) => {
      const near = wants.map((w, j) => (i === j ? w + by : w));
      return near[i] >= 0 && joinUp(near) !== null;
    }),
  );

/* ---- taking things without looking ---- */

/** `alike` of one color, or two different colors. */
export type Goal = { alike: number } | { different: 2 };

export const meets = (goal: Goal, grab: readonly number[]): boolean =>
  "alike" in goal ? grab.some((n) => n >= goal.alike) : grab.filter((n) => n > 0).length >= goal.different;

/** The fewest that could ever do it, with good luck. */
export const luckiest = (goal: Goal): number => ("alike" in goal ? goal.alike : goal.different);

/** The biggest grab that still misses the goal, found by trying every grab. */
export function unluckiest(counts: readonly number[], goal: Goal): number[] {
  let worst: number[] = [];
  const grab: number[] = [];
  const go = () => {
    if (grab.length < counts.length) {
      for (let n = 0; n <= counts[grab.length]; n++) {
        grab.push(n);
        go();
        grab.pop();
      }
    } else if (!meets(goal, grab) && total(grab) >= total(worst)) worst = [...grab];
  };
  go();
  return worst;
}

/* ---- covering a board with dominoes ---- */

/** Squares are numbered from 0 along each row in turn. */
export interface Board {
  rows: number;
  cols: number;
  /** The squares that have been cut away, in order. */
  cut: readonly number[];
}

export const squaresOf = ({ rows, cols, cut }: Board): number[] =>
  Array.from({ length: rows * cols }, (_, s) => s).filter((s) => !cut.includes(s));
/** The top left square is light, and the colors take turns from there. */
export const isDark = (cols: number, s: number): boolean => (Math.floor(s / cols) + (s % cols)) % 2 === 1;
export const touch = (cols: number, a: number, b: number): boolean => {
  const [low, high] = a < b ? [a, b] : [b, a];
  return high - low === cols || (high - low === 1 && high % cols !== 0);
};
export const colorsOf = (board: Board, squares = squaresOf(board)): { light: number; dark: number } => {
  const dark = squares.filter((s) => isDark(board.cols, s)).length;
  return { light: squares.length - dark, dark };
};

/** Whether you can get from any square to any other through squares that touch. */
export function isJoined(board: Board): boolean {
  const squares = squaresOf(board);
  const reached = new Set(squares.slice(0, 1));
  for (const at of reached) for (const s of squares) if (touch(board.cols, at, s)) reached.add(s);
  return reached.size === squares.length;
}

/** Covers a board with dominoes, or null if no way works. */
export function cover(board: Board): Pair[] | null {
  const { cols } = board;
  const free = new Set(squaresOf(board));
  const placed: Pair[] = [];
  /** Squares left over that are already known not to work, so none is tried twice. */
  const failed = new Set<string>();
  const go = (): boolean => {
    if (free.size === 0) return true;
    const key = [...free].sort((a, b) => a - b).join();
    if (failed.has(key)) return false;
    const a = Math.min(...free);
    for (const b of [a + 1, a + cols])
      if (free.has(b) && touch(cols, a, b)) {
        free.delete(a);
        free.delete(b);
        placed.push([a, b]);
        if (go()) return true;
        placed.pop();
        free.add(a).add(b);
      }
    failed.add(key);
    return false;
  };
  return go() ? placed : null;
}

/** A loop through every square of a board with an even number of rows: along the top, back and forth, and up the left. */
export function loopOf({ rows, cols }: Pick<Board, "rows" | "cols">): number[] {
  const loop = Array.from({ length: cols }, (_, c) => c);
  for (let r = 1; r < rows; r++) {
    const row = Array.from({ length: cols - 1 }, (_, i) => r * cols + i + 1);
    loop.push(...(r % 2 ? row.reverse() : row));
  }
  for (let r = rows - 1; r > 0; r--) loop.push(r * cols);
  return loop;
}

/** Covers a board along its loop. It works whenever the two squares cut are different colors. */
export function coverLoop(board: Board): Pair[] {
  const loop = loopOf(board);
  const from = loop.indexOf(board.cut[0]);
  const rest = [...loop.slice(from), ...loop.slice(0, from)].filter((s) => !board.cut.includes(s));
  return Array.from({ length: rest.length / 2 }, (_, i) => [rest[2 * i], rest[2 * i + 1]] as const);
}
