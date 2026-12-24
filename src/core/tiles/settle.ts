import { add, equal, evaluate, len, sub, ZERO } from "./len";
import { displaySizes, tileSize } from "./system";
import type { Len, Tile, TileSystem } from "./types";

const EPS = 1e-6;

interface Side {
  /** Where the tile starts on this axis, as drawn. */
  at: number;
  /** Where it starts, exactly. */
  pos: Len;
  size: Len;
  /** Its size as drawn. */
  d: number;
}

/** How much a length grows when the symbols do: x + 2 has 1, 2x has 2, 7 has 0. */
const stretch = (l: Len) => Object.entries(l).reduce((n, [s, c]) => (s === "1" ? n : n + c), 0);
const same = (a: number, b: number) => Math.abs(a - b) < EPS;
const overlap = (a: Side, b: Side) => Math.min(a.at + a.d, b.at + b.d) - Math.max(a.at, b.at);

/** New exact positions along one axis (`main`), given where the tiles are across it (`cross`). */
function settleAxis(main: Side[], cross: Side[], sizes: Record<string, number>): Len[] {
  // Groups of tiles whose positions are tied together. offset[i] is tile i's start, measured from its group's root.
  const group = main.map((_, i) => i);
  const offset: Len[] = main.map(() => ZERO);
  /** Ties two tiles: j starts `gap` after i. Does nothing if they're already tied. */
  const tie = (i: number, j: number, gap: Len) => {
    const [gi, gj] = [group[i], group[j]];
    if (gi === gj) return;
    const shift = sub(add(offset[i], gap), offset[j]);
    group.forEach((g, k) => {
      if (g !== gj) return;
      group[k] = gi;
      offset[k] = add(offset[k], shift);
    });
  };
  const n = main.length;
  const end = (s: Side) => s.at + s.d;
  const alignStart = (i: number, j: number) => tie(i, j, ZERO);
  const alignEnd = (i: number, j: number) => tie(i, j, sub(main[i].size, main[j].size));

  // 1. Tiles that share an edge stay joined along it.
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++)
      if (i !== j && same(end(main[i]), main[j].at) && overlap(cross[i], cross[j]) > EPS) tie(i, j, main[i].size);
  // 2. So do the outside edges of the whole arrangement.
  const lo = Math.min(...main.map((s) => s.at));
  const hi = Math.max(...main.map(end));
  const first = main.findIndex((s) => same(s.at, lo));
  const last = main.findIndex((s) => same(end(s), hi));
  for (let j = 0; j < n; j++) if (same(main[j].at, lo)) alignStart(first, j);
  for (let j = 0; j < n; j++) if (same(end(main[j]), hi)) alignEnd(last, j);
  // 3. Then edges that line up, for tiles that touch across the axis first, then any others.
  for (const touching of [true, false])
    for (let i = 0; i < n; i++)
      for (let j = i + 1; j < n; j++) {
        const gap = overlap(cross[i], cross[j]);
        if (touching && !(same(gap, 0) && overlap(main[i], main[j]) > EPS)) continue;
        if (same(main[i].at, main[j].at)) alignStart(i, j);
        else if (same(end(main[i]), end(main[j]))) alignEnd(i, j);
      }

  // Place each group, from the origin outwards, so that it moves with whatever comes before it.
  const out: Len[] = main.map((s) => s.pos);
  const done = new Set<number>();
  const order = main.map((_, i) => i).sort((a, b) => main[a].at - main[b].at);
  for (const i of order) {
    if (done.has(group[i])) continue;
    let start = same(main[i].at, 0) ? ZERO : main[i].pos;
    if (!equal(start, ZERO)) {
      const before = order.filter((k) => done.has(group[k]) && end(main[k]) <= main[i].at + EPS);
      const beside = before.filter((k) => overlap(cross[k], cross[i]) > EPS);
      for (const k of beside.length ? beside : before) {
        const edge = add(out[k], main[k].size);
        const units = main[i].at - evaluate(edge, sizes);
        // Only whole units keep lengths exact.
        if (same(units, Math.round(units)) && stretch(edge) > stretch(start))
          start = add(edge, len({ "1": Math.round(units) }));
      }
    }
    main.forEach((_, k) => {
      if (group[k] === group[i]) out[k] = add(start, sub(offset[k], offset[i]));
    });
    done.add(group[i]);
  }
  return out;
}

/**
 * Rewrites positions so that tiles which are flush on screen are flush for every
 * x, without moving anything as drawn.
 *
 * A tile dropped on empty board lands on a whole unit, say 5. Slide an x-tile in
 * beside it and the two touch, but only because x is drawn 5 long. Here the tile
 * is recorded at x instead. If some tiles can't stay flush (an x-tile lying
 * along five 1-tiles), the ones that share an edge win.
 */
export function settle(tiles: readonly Tile[], system: TileSystem): Tile[] {
  if (!tiles.length) return [];
  const sizes = displaySizes(system);
  const side = (pos: Len, size: Len): Side => ({ at: evaluate(pos, sizes), pos, size, d: evaluate(size, sizes) });
  const xs = tiles.map((t) => side(t.pos.x, tileSize(system, t).w));
  const ys = tiles.map((t) => side(t.pos.y, tileSize(system, t).h));
  const nx = settleAxis(xs, ys, sizes);
  const ny = settleAxis(ys, xs, sizes);
  return tiles.map((t, i) =>
    equal(nx[i], t.pos.x) && equal(ny[i], t.pos.y) ? t : { ...t, pos: { x: nx[i], y: ny[i] } },
  );
}
