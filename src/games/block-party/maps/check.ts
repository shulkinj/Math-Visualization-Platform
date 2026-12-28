/** What makes a map fair and worth playing. The tests hold every map in the library to this. */
import { type Block, type BoardMap, type Cell, DIRECTIONS, falls, floorOf, footprint, isDocked, overlaps, roll, sameCell, sizeOf, standing, tileAt, transformMap } from "../board"; // prettier-ignore
import { placeId, reachable, solve } from "../solve";

export const DSTAR = { min: 9, max: 12 };
/** The share of pairs of players whose shortest paths must cross. */
export const CONTENTION = 0.7;

const cellId = (c: Cell) => `${c.x},${c.y}`;

/** Every cell a slot's shortest path touches. */
export function pathCells(map: BoardMap, slot: number): Set<string> {
  let at = standing(map.slots[slot].start);
  const cells = new Set(footprint(at).map(cellId));
  for (const d of solve(map, slot)?.path ?? []) {
    at = roll(at, d);
    footprint(at).forEach((c) => cells.add(cellId(c)));
  }
  return cells;
}

/** The share of pairs of slots whose shortest paths have two cells or more in common. */
export function contention(map: BoardMap): number {
  const paths = map.slots.map((_, i) => pathCells(map, i));
  let pairs = 0;
  let meet = 0;
  for (let i = 0; i < paths.length; i++)
    for (let j = i + 1; j < paths.length; j++) {
      pairs++;
      if ([...paths[i]].filter((c) => paths[j].has(c)).length >= 2) meet++;
    }
  return meet / pairs;
}

/** Can the slot still get from start to goal with a block parked here? */
export function openWith(map: BoardMap, slot: number, parked: Block): boolean {
  const { start, goal } = map.slots[slot];
  const { width } = sizeOf(map);
  const from = standing(start);
  if (overlaps(parked, from) || overlaps(parked, standing(goal))) return true;
  const seen = new Set([placeId(from, width)]);
  const list = [from];
  for (const at of list) {
    if (isDocked(at, goal)) return true;
    for (const d of DIRECTIONS) {
      const to = roll(at, d);
      if (falls(map, to) || overlaps(to, parked) || seen.has(placeId(to, width))) continue;
      seen.add(placeId(to, width));
      list.push(to);
    }
  }
  return false;
}

/** Places where one parked block would shut slot 1 out of its goal. By symmetry it's the same for the others. */
export const chokes = (map: BoardMap): Block[] =>
  reachable(map, standing(map.slots[0].start)).filter((parked) => !openWith(map, 0, parked));

/** Everything wrong with a map. Empty for a good one. */
export function problemsWith(map: BoardMap): string[] {
  const problems: string[] = [];
  const { width, height } = sizeOf(map);
  if (map.rows.some((r) => r.length !== width) || width !== height) return ["It isn't a square."];

  // Two slots: a half turn. Four slots: a quarter turn.
  const turned = transformMap(map, map.slots.length === 4 ? 1 : 2);
  if (turned.rows.join() !== map.rows.join()) problems.push("Turning it changes the floor.");
  if (!map.slots.every((_, i) => {
    const to = map.slots[(i + 1) % map.slots.length];
    return sameCell(turned.slots[i].start, to.start) && sameCell(turned.slots[i].goal, to.goal);
  })) problems.push("Turning it doesn't move each player's start and goal to the next player's."); // prettier-ignore

  const solutions = map.slots.map((_, i) => solve(map, i));
  if (solutions.some((s) => !s)) return [...problems, "A goal can't be reached."];
  const lengths = solutions.map((s) => s!.dstar);
  if (new Set(lengths).size > 1) problems.push(`Some paths are shorter: ${lengths.join(", ")}.`);
  if (lengths.some((d) => d < DSTAR.min || d > DSTAR.max)) problems.push(`The shortest path is ${lengths[0]} rolls.`);

  map.slots.forEach(({ start, goal }, i) => {
    if (tileAt(map, start) !== ".") problems.push(`Start ${i + 1} isn't plain floor.`);
    if (tileAt(map, goal) !== ".") problems.push(`Goal ${i + 1} isn't plain floor.`);
    const ways = DIRECTIONS.filter((d) => !falls(map, roll(standing(goal), d)));
    if (ways.length < 2) problems.push(`Goal ${i + 1} can be entered only one way.`);
  });

  const touched = new Set(reachable(map, standing(map.slots[0].start)).flatMap(footprint).map(cellId));
  const floor = floorOf(map);
  const missed = floor.filter((c) => !touched.has(cellId(c)));
  if (missed.length) problems.push(`Nobody can get to ${missed.map(cellId).join(" ")}.`);
  const next = (c: Cell) => DIRECTIONS.filter((d) => tileAt(map, stepTo(c, d)) !== "#").length;
  const ends = floor.filter((c) => next(c) < 2);
  if (ends.length) problems.push(`Dead ends at ${ends.map(cellId).join(" ")}.`);
  if (!floor.some((c) => c.fragile)) problems.push("It has no fragile tiles.");
  if (contention(map) < CONTENTION) problems.push("The players' paths hardly meet.");
  const shut = chokes(map);
  if (shut.length) problems.push(`One parked block can shut someone out: ${shut.map((b) => `${b.orient} ${cellId(b)}`).join("; ")}.`); // prettier-ignore
  return problems;
}

const stepTo = ({ x, y }: Cell, d: (typeof DIRECTIONS)[number]): Cell => ({
  x: x + (d === "east" ? 1 : d === "west" ? -1 : 0),
  y: y + (d === "north" ? 1 : d === "south" ? -1 : 0),
});
