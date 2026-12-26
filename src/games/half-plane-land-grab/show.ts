/**
 * When everything happens in the reveal, in milliseconds from its start. The rules only need its length; the screens
 * use the rest, so the projector and every device tell the same story at the same time.
 */
import type { Resolution } from "./resolve";

/** At most this many contests get the camera to themselves. The others just settle. */
export const SPOTLIGHTS = 4;

export interface Span {
  from: number;
  to: number;
}

export interface Show {
  /** Nibs trace every fence. */
  draw: Span;
  /** Color spreads over each claim. */
  wash: Span;
  /** Everywhere two groups overlap flashes. */
  flash: Span;
  /** One contest at a time. `contest` is a position in the resolution's list. */
  contests: (Span & { contest: number })[];
  /** Land settles, with +points. */
  settle: Span;
  /** Boom points sparkle. */
  boom: Span;
  end: number;
}

export function planShow(r: Resolution, hasZone: boolean): Show {
  const lead = hasZone ? 600 : 200;
  let at = lead;
  const span = (ms: number, overlap = 0): Span => {
    const from = at - overlap;
    at = from + ms;
    return { from, to: at };
  };
  if (!r.claims.some((c) => c.cells.length)) {
    const nothing = { from: 1800, to: 1800 };
    const draw = { from: lead, to: 1800 };
    return { draw, wash: nothing, flash: nothing, contests: [], settle: nothing, boom: nothing, end: 2600 };
  }
  const draw = span(1700);
  const wash = span(1300, 300);
  const flash = span(r.contests.length ? 800 : 0);
  // The biggest ones, but a won contest first: "the tighter fence wins" should come before any exception.
  const order = r.contests.map((_, i) => i);
  const firstWon = order.find((i) => r.contests[i].winner !== null);
  const chosen = [...(firstWon === undefined ? [] : [firstWon]), ...order.filter((i) => i !== firstWon)];
  const contests = chosen.slice(0, SPOTLIGHTS).map((contest) => ({ contest, ...span(3000) }));
  const settle = span(2000);
  const boom = span(r.claims.some((c) => c.boom) ? 1300 : 0, r.claims.some((c) => c.boom) ? 300 : 0);
  return { draw, wash, flash, contests, settle, boom, end: at + 700 };
}

export const showMs = (r: Resolution, hasZone: boolean) => planShow(r, hasZone).end;
