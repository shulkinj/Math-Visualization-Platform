/**
 * What happens when everyone's routes are played at once. Nothing here is up to chance, and the answer never depends on
 * the order of the blocks, so a team can work the whole run out before pressing the button.
 *
 * Every turn, each block makes its next move together with all the others. A block whose route has ended stays put, and
 * one that's home is out of the way from the next turn on. Two blocks bump if they'd end a turn on the same tile, or if
 * they'd trade places. Following a block that really moves away is fine. The first bump stops the run.
 */
import { type Block, type Board, type Cell, fits, isHome, type Move, movesIn, overlaps, roll, standing } from "./board";

/** The longest route anyone can plan. Every board can be done in far fewer. */
export const ROUTE_MAX = 24;

/** Where a route takes a block: its start, and then its place after each move. */
export function track(start: Cell, route: string): Block[] {
  const out = [standing(start)];
  for (const m of movesIn(route)) out.push(roll(out.at(-1)!, m));
  return out;
}

/** Whether a route is one the planner would let you make: on the floor all the way, and nothing after getting home. */
export function isRoute(board: Board, block: number, route: string): boolean {
  if (route.length > ROUTE_MAX) return false;
  const { start, goal } = board.blocks[block];
  const at = track(start, route);
  return at.every((b, i) => fits(board, b) && (i === 0 || i === at.length - 1 || !isHome(b, goal)));
}

export const getsHome = (board: Board, block: number, route: string) =>
  route.length > 0 && isHome(track(board.blocks[block].start, route).at(-1)!, board.blocks[block].goal);

/** Would these two get in each other's way, one going from `a0` to `a1` and the other from `b0` to `b1`? */
export const clash = (a0: Block, a1: Block, b0: Block, b1: Block) =>
  overlaps(a1, b1) || (overlaps(a1, b0) && overlaps(b1, a0));

/** Something on the board for a whole run: a student's block, or a gray one. */
export interface Mover {
  /** Null once it's home. Turn 0 is before anything moves. */
  at(turn: number): Block | null;
  /** The move it makes on this turn, from 1. */
  move(turn: number): Move;
}

export function moverOf(board: Board, block: number, route: string): Mover {
  const at = track(board.blocks[block].start, route);
  const home = getsHome(board, block, route);
  return {
    at: (t) => (t < at.length ? at[t] : home ? null : at.at(-1)!),
    move: (t) => (route[t - 1] ?? "-") as Move,
  };
}

export function loopOf(board: Board, loop: number): Mover {
  const { start, route } = board.loops[loop];
  const at = track(start, route);
  return { at: (t) => at[t % route.length], move: (t) => route[(t - 1) % route.length] as Move };
}

/** The students' blocks first, then the gray ones. */
export const moversOf = (board: Board, routes: readonly string[]): Mover[] => [
  ...board.blocks.map((_, i) => moverOf(board, i, routes[i])),
  ...board.loops.map((_, i) => loopOf(board, i)),
];

/** Do these two bump on this turn? */
export function bumps(a: Mover, b: Mover, turn: number): boolean {
  const [a0, a1, b0, b1] = [a.at(turn - 1), a.at(turn), b.at(turn - 1), b.at(turn)];
  return !!a0 && !!a1 && !!b0 && !!b1 && clash(a0, a1, b0, b1);
}

export interface Run {
  routes: string[];
  /** How many turns were played, with the one that ended in a bump. */
  turns: number;
  /** Everyone who bumped on the last turn, students' blocks first and then gray ones. Empty if nobody did. */
  bumped: number[];
  /** The blocks that got home. */
  home: number[];
  /** Everyone got home. */
  done: boolean;
}

export function play(board: Board, routes: readonly string[]): Run {
  const movers = moversOf(board, routes);
  const last = Math.max(0, ...routes.map((r) => r.length));
  const homeBy = (t: number) => board.blocks.flatMap((_, i) => (routes[i].length <= t && getsHome(board, i, routes[i]) ? [i] : [])); // prettier-ignore
  for (let t = 1; t <= last; t++) {
    const bumped = movers.flatMap((a, i) => (movers.some((b, j) => i !== j && bumps(a, b, t)) ? [i] : []));
    if (bumped.length) return { routes: [...routes], turns: t, bumped, home: homeBy(t - 1), done: false };
  }
  const home = homeBy(last);
  return { routes: [...routes], turns: last, bumped: [], home, done: home.length === board.blocks.length };
}
