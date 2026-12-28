import { findAnswers } from "../../core/puzzles";

/** A puzzle. Squares are numbered from 0 along each row, from the top left. */
export interface Errands {
  size: number;
  /** Where the knight starts. */
  knight: number;
  /** The circles to land on, in order of their squares, so they don't give the route away. */
  circles: number[];
  /** The circle that must come last, when it's marked. */
  last?: number;
  /** It may be impossible, and the student can say so. */
  maybe?: true;
}

export const SIZES = [4, 5];
export const MOST_CIRCLES = 12;
export const [LIGHT, DARK] = [0, 1];

export const rowOf = (size: number, square: number) => Math.floor(square / size);
export const colOf = (size: number, square: number) => square % size;
/** The top left square is light, as on a real chessboard. */
export const colorOf = (size: number, square: number) => (rowOf(size, square) + colOf(size, square)) % 2;

export function isMove(size: number, a: number, b: number): boolean {
  const across = Math.abs(colOf(size, a) - colOf(size, b));
  const down = Math.abs(rowOf(size, a) - rowOf(size, b));
  return (across === 1 && down === 2) || (across === 2 && down === 1);
}

/** For each board size, the squares a knight can go to from each square. */
const MOVES = new Map(
  SIZES.map((size) => {
    const squares = Array.from({ length: size * size }, (_, i) => i);
    return [size, squares.map((a) => squares.filter((b) => isMove(size, a, b)))];
  }),
);
export const movesFrom = (size: number, square: number): readonly number[] => MOVES.get(size)![square];

/**
 * Follows every route on from `path`. `routes` stops at two. `deadEnds` counts the ways to get stuck with circles left
 * over, and is only complete when there are fewer than two routes.
 */
export function explore({ size, knight, circles, last }: Errands, path: readonly number[] = []) {
  let deadEnds = 0;
  const left = circles.length - path.length;
  const routes = findAnswers<number>({
    most: left,
    choices: (soFar) => {
      const at = soFar.at(-1) ?? path.at(-1) ?? knight;
      const next = movesFrom(size, at).filter(
        (s) =>
          circles.includes(s) &&
          !soFar.includes(s) &&
          !path.includes(s) &&
          // Landing on the marked circle early would end the route.
          (s !== last || soFar.length === left - 1),
      );
      if (next.length === 0) deadEnds++;
      return next;
    },
    isAnswer: (soFar) => soFar.length === left,
  }).map((rest) => [...path, ...rest]);
  return { routes, deadEnds };
}

/** Where the first step that isn't a knight's move lands, as a place in the path. -1 if every step is one. */
export const badStep = ({ size, knight }: Errands, path: readonly number[]) =>
  path.findIndex((s, i) => !isMove(size, i === 0 ? knight : path[i - 1], s));

/** Every pair of squares a move apart, counting the knight's own square: the puzzle as a map. */
export function linesIn({ size, knight, circles }: Errands): [number, number][] {
  const all = [knight, ...circles];
  return all.flatMap((a, i) =>
    all.slice(i + 1).flatMap((b): [number, number][] => (isMove(size, a, b) ? [[a, b]] : [])),
  );
}

/** The circles with only one line. The knight can arrive but not leave, so each would have to come last. */
export function endsIn(puzzle: Errands): number[] {
  const lines = linesIn(puzzle);
  return puzzle.circles.filter((c) => lines.filter((l) => l.includes(c)).length === 1);
}

/** How many circles are light, and how many are dark. */
export function colorsIn({ size, circles }: Errands): [light: number, dark: number] {
  const dark = circles.filter((c) => colorOf(size, c) === DARK).length;
  return [circles.length - dark, dark];
}

/** How many circles of each color a whole route lands on. Its first is the other color from the knight's square. */
export function colorsNeeded({ size, knight, circles }: Errands): [light: number, dark: number] {
  const [more, fewer] = [Math.ceil(circles.length / 2), Math.floor(circles.length / 2)];
  return colorOf(size, knight) === LIGHT ? [fewer, more] : [more, fewer];
}

/** Why it can't be done, when there's a reason students can find. */
export function whyNot(puzzle: Errands): "colors" | "ends" | null {
  if (colorsIn(puzzle)[LIGHT] !== colorsNeeded(puzzle)[LIGHT]) return "colors";
  return endsIn(puzzle).length > 1 ? "ends" : null;
}

/** Whether the knight and every circle have at least one line. Without that, it's too easy to see it can't be done. */
export function isJoined(puzzle: Errands): boolean {
  const reached = new Set(linesIn(puzzle).flat());
  return [puzzle.knight, ...puzzle.circles].every((s) => reached.has(s));
}

/** A puzzle in a share link, such as "5 22 6,8,11,12 12". A "?" at the end means it might be impossible. */
export const writePuzzle = ({ size, knight, circles, last, maybe }: Errands) =>
  [size, knight, circles.join(","), last ?? "-", ...(maybe ? ["?"] : [])].join(" ");

/** Reads a puzzle from a share link, which anyone can edit. Null unless it makes sense. */
export function readPuzzle(text: string): Errands | null {
  const match = /^([45]) (\d{1,2}) (\d{1,2}(?:,\d{1,2}){0,11}) (\d{1,2}|-)( \?)?$/.exec(text);
  if (!match) return null;
  const [size, knight] = [Number(match[1]), Number(match[2])];
  const circles = match[3].split(",").map(Number);
  const last = match[4] === "-" ? undefined : Number(match[4]);
  if ([knight, ...circles].some((s) => s >= size * size)) return null;
  if (new Set([knight, ...circles]).size !== circles.length + 1) return null;
  if (last !== undefined && !circles.includes(last)) return null;
  const puzzle: Errands = { size, knight, circles: circles.sort((a, b) => a - b), ...(last !== undefined && { last }) };
  const impossible = explore(puzzle).routes.length === 0;
  return match[5] || impossible ? { ...puzzle, maybe: true } : puzzle;
}
