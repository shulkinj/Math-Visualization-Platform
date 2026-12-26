/** Drawing the first map: where everyone starts, and where the gems are. */
import { chebyshev, placeClusters, placeSpaced, shuffle } from "../../core/math";
import { across, FREE, indexOf, onMap, pointAt, type Point } from "./map";
import type { Group, Player } from "./state";

/** Headquarters are at least this far apart, so everyone's 3×3 plot is their own. */
export const SPACING = 4;
/** How far from their team's center a player may start. */
export const TEAM_RADIUS = 8;
export const GEMS = [
  { value: 5, share: 0.03 },
  { value: 3, share: 0.08 },
] as const;
/** Gems stay further than this from every headquarters. */
const GEM_GAP = 2;

export const plotOf = (half: number, [x, y]: Point): number[] =>
  [-1, 0, 1].flatMap((dy) =>
    [-1, 0, 1].flatMap((dx) => (onMap(half, [x + dx, y + dy]) ? [indexOf(half, [x + dx, y + dy])] : [])),
  );

export function makeMap(
  half: number,
  players: readonly Player[],
  groups: readonly Group[],
  rng: () => number,
): { owner: number[]; value: number[]; players: Player[]; groups: Group[] } {
  // One in from the edge, so the whole plot fits.
  const room = { half: half - 1, spacing: SPACING, rng };
  const teams = groups.some((g) => g.team !== undefined);
  const spots = new Map<number, Point>();
  const centers: (Point | undefined)[] = [];
  if (teams) {
    const members = groups.map((_, g) => players.filter((p) => p.group === g));
    const clusters = placeClusters({ ...room, sizes: members.map((m) => m.length), radius: TEAM_RADIUS });
    if (!clusters) throw new Error(`No room for teams of ${members.map((m) => m.length).join(", ")}`);
    clusters.forEach((c, g) => {
      centers[g] = c.center;
      c.members.forEach((at, i) => spots.set(members[g][i].seat, at));
    });
  } else {
    const all = placeSpaced({ ...room, count: players.length });
    if (!all) throw new Error(`No room for ${players.length} players`);
    players.forEach((p, i) => spots.set(p.seat, all[i]));
  }

  const count = across(half) ** 2;
  const owner = Array<number>(count).fill(FREE);
  const value = Array<number>(count).fill(1);
  const placed = players.map((p) => {
    const hq = spots.get(p.seat)!;
    for (const i of plotOf(half, hq)) owner[i] = p.group;
    return { ...p, hq, worth: 9 };
  });
  const open = shuffle(
    rng,
    owner.flatMap((_, i) => (placed.every((p) => chebyshev(p.hq, pointAt(half, i)) > GEM_GAP) ? [i] : [])),
  );
  for (const g of GEMS) for (const i of open.splice(0, Math.round(count * g.share))) value[i] = g.value;
  return {
    owner,
    value,
    players: placed,
    groups: groups.map((g, i) => (centers[i] ? { ...g, center: centers[i] } : g)),
  };
}

/**
 * Where someone who arrives late can start: a whole free plot, as near their team as possible. If there's none, the
 * free point with the most free land around it. Null once there's no free land at all.
 */
export function lateSpot(
  half: number,
  owner: readonly number[],
  taken: readonly Point[],
  center: Point | undefined,
  rng: () => number,
): Point | null {
  const free = shuffle(
    rng,
    owner.flatMap((g, i) => (g === FREE ? [pointAt(half, i)] : [])),
  );
  const openAround = (p: Point) => plotOf(half, p).filter((i) => owner[i] === FREE).length;
  const valid = free.filter((p) => openAround(p) === 9 && taken.every((q) => chebyshev(p, q) >= SPACING));
  const from = valid.length ? valid : free;
  const cost = (p: Point) => (valid.length ? 0 : -100 * openAround(p)) + (center ? chebyshev(p, center) : 0);
  return from.reduce<Point | null>((best, p) => (best === null || cost(p) < cost(best) ? p : best), null);
}
