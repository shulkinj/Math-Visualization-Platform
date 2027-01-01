/** A stand-in for a student, for the simulator and the tests. It sees only what a student is sent. */
import { pick } from "../../core/math";
import { getsHome, loopOf, moverOf, play } from "./run";
import type { Action } from "./rules";
import { periodOf, wayAround } from "./solve";
import type { PlayerView } from "./views";

/** Null to wait. */
export function chooseAction(v: PlayerView, rng: () => number): Action | null {
  const { team, board, round, phase } = v;
  if (phase !== "play" || !team || team.running || team.done) return null;
  if (team.turns !== null) return { type: "done", round, on: true };
  const { routes, blocks } = team;
  const home = routes.map((r, i) => getsHome(board, i, r));
  const loops = board.loops.map((_, i) => loopOf(board, i));
  const route = (block: number, around: number[]): Action | null => {
    const others = [...around.map((i) => moverOf(board, i, routes[i])), ...loops];
    const settled = Math.max(0, ...around.map((i) => routes[i].length));
    const way = wayAround(board, block, others, { settled, period: periodOf(board) });
    return way && way !== routes[block] ? { type: "route", round, block, route: way } : null;
  };

  const mine = blocks.flatMap((b, i) => (b.mine ? [i] : []));
  const missing = mine.filter((i) => !home[i]);
  // The first try is often a hasty one, as a student's might be.
  const planned = (not: number) => (rng() < 0.4 ? [] : routes.flatMap((_, i) => (i !== not && home[i] ? [i] : [])));
  if (missing.length) {
    const block = pick(rng, missing);
    return route(block, planned(block)) ?? route(block, []);
  }
  if (!home.every(Boolean)) return null;
  const { bumped } = play(board, routes);
  const ready = team.members.find((m) => m.id === v.me.id)?.voted;
  if (!bumped.length || rng() < 0.1) return ready ? null : { type: "run", round, on: true };
  const trouble = mine.filter((i) => bumped.includes(i));
  if (!trouble.length || rng() < 0.4) return null;
  const block = pick(rng, trouble);
  return route(block, routes.flatMap((_, i) => (i === block ? [] : [i]))) ?? route(block, planned(block)); // prettier-ignore
}
