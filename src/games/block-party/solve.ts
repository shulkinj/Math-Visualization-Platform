/** Proofs: the fewest turns a board can be done in. For the board library, its tests, and the bots. */
import { type Block, type Board, type Cell, fits, type Floor, isHome, type Move, MOVES, ROLLS, roll, sizeOf, standing } from "./board"; // prettier-ignore
import { bumps, clash, loopOf, type Mover, ROUTE_MAX } from "./run";

const ORIENTS = { stand: 0, lieX: 1, lieY: 2 } as const;
/** A number for each place a block can be. */
export const placeId = ({ x, y, orient }: Block, width: number) => (y * width + x) * 3 + ORIENTS[orient];

/** How many rolls every place is from standing on the goal, with nothing in the way. Every roll can be undone. */
export function distances(floor: Floor, goal: Cell): Map<number, number> {
  const { width } = sizeOf(floor);
  const far = new Map([[placeId(standing(goal), width), 0]]);
  const list = [standing(goal)];
  for (const at of list)
    for (const d of ROLLS) {
      const to = roll(at, d);
      if (!fits(floor, to) || far.has(placeId(to, width))) continue;
      far.set(placeId(to, width), far.get(placeId(at, width))! + 1);
      list.push(to);
    }
  return far;
}

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
/** After this many turns, all the gray blocks are back where they started. */
export const periodOf = (board: Board) =>
  board.loops.reduce((n, l) => (n * l.route.length) / gcd(n, l.route.length), 1);

/**
 * One block's quickest way home around others whose routes are known. Null if there's none within the longest route.
 * `settled` is the turn after which none of `others` does anything new, apart from repeating every `period` turns.
 */
export function wayAround(
  board: Board,
  block: number,
  others: readonly Mover[],
  { settled = 0, period = 1, waits = true, max = ROUTE_MAX }: { settled?: number; period?: number; waits?: boolean; max?: number } = {}, // prettier-ignore
): string | null {
  const { start, goal } = board.blocks[block];
  const { width } = sizeOf(board);
  const when = (t: number) => (t < settled ? t : settled + ((t - settled) % period));
  const seen = new Set<string>();
  let edge = [{ at: standing(start), route: "" }];
  for (let t = 1; t <= max && edge.length; t++) {
    const next: typeof edge = [];
    for (const { at, route } of edge)
      for (const m of waits ? MOVES : ROLLS) {
        const to = roll(at, m);
        const key = `${placeId(to, width)}:${when(t)}`;
        if (seen.has(key) || !fits(board, to)) continue;
        const me: Mover = { at: (n) => (n === t ? to : at), move: () => m };
        if (others.some((o) => bumps(me, o, t))) continue;
        if (isHome(to, goal)) return route + m;
        seen.add(key);
        next.push({ at: to, route: route + m });
      }
    edge = next;
  }
  return null;
}

/** For a board with one block: its quickest way home around the gray ones. */
export const solveAlone = (board: Board, waits = true) =>
  wayAround(board, 0, board.loops.map((_, i) => loopOf(board, i)), { period: periodOf(board), waits }); // prettier-ignore

/** A route for each block that gets everyone home within `turns`, or null if there's no such thing. Tries everything. */
export function solveWithin(board: Board, turns: number, limit = Infinity): string[] | null {
  const { width } = sizeOf(board);
  const far = board.blocks.map((b) => distances(board, b.goal));
  const loops = board.loops.map((_, i) => loopOf(board, i));
  const failed = new Set<string>();
  let tried = 0;
  /** Null for a block that's home. */
  const search = (at: (Block | null)[], t: number): string[] | null => {
    if (at.every((b) => !b)) return at.map(() => "");
    if (t > turns) return null;
    const key = `${t}:${at.map((b) => (b ? placeId(b, width) : "")).join()}`;
    if (failed.has(key)) return null;
    if (++tried > limit) throw new RangeError("Too much to search");
    const to: (Block | null)[] = [];
    const moves: (Move | "")[] = [];
    const choose = (i: number): string[] | null => {
      if (i === at.length) {
        const rest = search(to.map((b, j) => (b && isHome(b, board.blocks[j].goal) ? null : b)), t + 1); // prettier-ignore
        return rest && rest.map((r, j) => moves[j] + r);
      }
      const from = at[i];
      if (!from) {
        [to[i], moves[i]] = [null, ""];
        return choose(i + 1);
      }
      const options = MOVES.map((m) => ({ m, b: roll(from, m) }))
        .map((o) => ({ ...o, d: fits(board, o.b) ? (far[i].get(placeId(o.b, width)) ?? Infinity) : Infinity }))
        .filter((o) => o.d <= turns - t)
        .sort((a, b) => a.d - b.d);
      for (const { m, b } of options) {
        if (at.slice(0, i).some((a, j) => a && clash(a, to[j]!, from, b))) continue;
        const me: Mover = { at: (n) => (n === t ? b : from), move: () => m };
        if (loops.some((l) => bumps(me, l, t))) continue;
        [to[i], moves[i]] = [b, m];
        const found = choose(i + 1);
        if (found) return found;
      }
      return null;
    };
    const found = choose(0);
    if (!found) failed.add(key);
    return found;
  };
  return search(board.blocks.map((b) => standing(b.start)), 1); // prettier-ignore
}

/** How many rolls each block needs with the board to itself. */
export const aloneOf = (board: Board) =>
  board.blocks.map((b) => distances(board, b.goal).get(placeId(standing(b.start), sizeOf(board).width)) ?? Infinity);

/** The fewest turns that get everyone home, and one way to do it. */
export function solveTogether(
  board: Board,
  max = ROUTE_MAX,
  limit = Infinity,
): { best: number; answer: string[] } | null {
  const least = Math.max(...aloneOf(board));
  for (let best = least; best <= max; best++) {
    const answer = solveWithin(board, best, limit);
    if (answer) return { best, answer };
  }
  return null;
}
