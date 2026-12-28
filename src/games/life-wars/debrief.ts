/** What was worth noticing in a run. Worked out from the generations, which everyone can see. */
import { WILD, ZONE, type Board } from "../../core/life";
import { cornerOf, EMPTY, FIRST, placeAt, type Grid } from "./layout";
import type { Common } from "./views";

/** One place's cells over a whole run. */
export interface Story {
  start: number;
  end: number;
  most: number;
  /** The first generation with the most cells. */
  mostAt: number;
  /** Cells born inside zones of other colors. */
  away: number;
}

export type RunView = Pick<Common, "places" | "roster"> & Grid;

export function storiesOf(view: RunView, frames: readonly Board[]): Story[] {
  const { places, roster } = view;
  const group = places.map((seat) => (seat === EMPTY ? -1 : roster[seat][1]));
  const out = places.map((): Story => ({ start: 0, end: 0, most: 0, mostAt: 0, away: 0 }));
  frames.forEach(({ w, cells }, g) => {
    const count = places.map(() => 0);
    cells.forEach((v, i) => {
      if (v < FIRST) return;
      const place = v - FIRST;
      count[place]++;
      if (!g || frames[g - 1].cells[i]) return;
      const zone = placeAt(view, i % w, Math.floor(i / w));
      if (zone !== null && places[zone] !== EMPTY && group[zone] !== group[place]) out[place].away++;
    });
    out.forEach((s, place) => {
      const n = count[place];
      if (!g) s.start = n;
      if (n > s.most) [s.most, s.mostAt] = [n, g];
      s.end = n;
    });
  });
  return out;
}

const draw = (...rows: string[]) => rows.flatMap((r, y) => [...r].flatMap((c, x) => (c === "#" ? [[x, y] as const] : []))); // prettier-ignore
type Spots = readonly (readonly [x: number, y: number])[];

/** The same text for a shape whichever way it's turned or flipped. */
function outline(spots: Spots): string {
  const turns = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => {
    const turned = spots.map(([x, y]) => {
      const [a, b] = k & 4 ? [y, x] : [x, y];
      return [k & 1 ? -a : a, k & 2 ? -b : b];
    });
    const left = Math.min(...turned.map(([x]) => x));
    const top = Math.min(...turned.map(([, y]) => y));
    return turned.map(([x, y]) => `${x - left},${y - top}`).sort().join(" "); // prettier-ignore
  });
  return turns.sort()[0];
}

/** Patterns that never change have names in Life. These are the ones that turn up most. */
const STILL = new Map(
  (
    [
      ["block", draw("##", "##")],
      ["beehive", draw(".##.", "#..#", ".##.")],
      ["loaf", draw(".##.", "#..#", ".#.#", "..#.")],
      ["boat", draw("##.", "#.#", ".#.")],
      ["ship", draw("##.", "#.#", ".##")],
      ["tub", draw(".#.", "#.#", ".#.")],
      ["pond", draw(".##.", "#..#", "#..#", ".##.")],
    ] as const
  ).map(([name, spots]) => [outline(spots), name]),
);

export interface Quiet {
  place: number;
  /** "block", "beehive" and so on, or null if it has no name here. */
  name: string | null;
  size: number;
  /** The generation it has been the same since. */
  since: number;
  /** One of its cells. */
  x: number;
  y: number;
}

/** Someone's pattern that has sat still for at least this long counts as quiet. */
const STILL_FOR = 6;

export function quietOnes(frames: readonly Board[]): Quiet[] {
  const last = frames.length - 1;
  const { w, h, cells } = frames[last];
  const seen = new Set<number>();
  const out: Quiet[] = [];
  cells.forEach((v, first) => {
    if (!v || seen.has(first)) return;
    // Everything touching this cell, with places counted on from it so that wrapping around doesn't matter.
    const group = [{ i: first, x: first % w, y: Math.floor(first / w) }];
    seen.add(first);
    for (const at of group)
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const [x, y] = [at.x + dx, at.y + dy];
          const i = ((y + h) % h) * w + ((x + w) % w);
          if (!cells[i] || seen.has(i)) continue;
          seen.add(i);
          group.push({ i, x, y });
        }
    if (v === WILD || group.some(({ i }) => cells[i] !== v)) return;
    let since = last;
    while (since > 0 && group.every(({ i }) => frames[since - 1].cells[i] === v)) since--;
    if (last - since < STILL_FOR) return;
    const name = STILL.get(outline(group.map(({ x, y }) => [x, y] as const))) ?? null;
    out.push({ place: v - FIRST, name, size: group.length, since, x: first % w, y: Math.floor(first / w) });
  });
  return out.sort((a, b) => Number(!!b.name) - Number(!!a.name) || a.since - b.since || b.size - a.size);
}

export interface Highlight {
  text: string;
  /** Whose it is, or null for the whole board. */
  seat: number | null;
  /** The generation to look at. */
  generation: number;
  /** The cell to look at, or null for the whole board. */
  at: { x: number; y: number } | null;
}

const alive = ({ cells }: Board) => cells.reduce((n, v) => n + (v ? 1 : 0), 0);

export function highlightsOf(
  view: RunView,
  frames: readonly Board[],
): { highlights: Highlight[]; questions: string[] } {
  // prettier-ignore
  const last = frames.length - 1;
  const stories = storiesOf(view, frames);
  const nameOf = (place: number) => view.roster[view.places[place]][0];
  const middle = (place: number) => {
    const { x, y } = cornerOf(view, place);
    return { x: x + ZONE / 2, y: y + ZONE / 2 };
  };
  const best = (score: (s: Story) => number) => {
    const top = stories.reduce((a, s, i) => (score(s) > score(stories[a]) ? i : a), 0);
    return score(stories[top]) > 0 ? top : null;
  };
  const highlights: Highlight[] = [];
  const questions: string[] = [];

  const grew = best((s) => s.end - s.start);
  if (grew !== null) {
    const { start, end } = stories[grew];
    highlights.push({ text: `${nameOf(grew)} grew the most, from ${start} cells to ${end}.`, seat: view.places[grew], generation: last, at: middle(grew) }); // prettier-ignore
  }
  const away = best((s) => s.away);
  if (away !== null)
    highlights.push({ text: `${nameOf(away)} had the most cells born in other colors' zones: ${stories[away].away}.`, seat: view.places[away], generation: stories[away].mostAt, at: middle(away) }); // prettier-ignore
  const [quiet] = quietOnes(frames);
  if (quiet) {
    const what = quiet.name ?? `group of ${quiet.size}`;
    highlights.push({ text: `${nameOf(quiet.place)}'s ${what} hasn't changed since generation ${quiet.since}.`, seat: view.places[quiet.place], generation: last, at: { x: quiet.x, y: quiet.y } }); // prettier-ignore
    questions.push(
      `Count the live neighbors of each cell in ${nameOf(quiet.place)}'s ${what}. Why does it never change?`,
    );
  }
  const sizes = frames.map(alive);
  const full = sizes.indexOf(Math.max(...sizes));
  highlights.push({ text: `The board was fullest at generation ${full}, with ${sizes[full]} cells.`, seat: null, generation: full, at: null }); // prettier-ignore
  // Only if there was time afterwards to see it empty.
  if (full <= last - STILL_FOR) questions.push(`What stopped the board from filling up after generation ${full}?`);
  questions.push(
    "Whose cells did something in the shared run that they didn't do in a test? What did the neighbors change?",
    "Find a cell that was just born. Which three cells made it, and why is it that color?",
    "Go back to generation 0. Could you have told who would do well?",
  );
  return { highlights, questions };
}
