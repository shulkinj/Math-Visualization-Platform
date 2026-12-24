import { add, equal, evaluate, len, sub, ZERO } from "./len";
import { fromTiles, multiply, sub as polySub, type Poly } from "./poly";
import { settle } from "./settle";
import { displaySizes, nearSizes, sampleSizes, sizeOf, tileSize } from "./system";
import type { Len, Pos, Sym, Tile, TileSystem } from "./types";

const EPS = 1e-9;

interface Rect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

function rectAt(system: TileSystem, t: Tile, sizes: Record<Sym, number>): Rect {
  const { w, h } = tileSize(system, t);
  const x0 = evaluate(t.pos.x, sizes);
  const y0 = evaluate(t.pos.y, sizes);
  return { x0, y0, x1: x0 + evaluate(w, sizes), y1: y0 + evaluate(h, sizes) };
}

const overlapArea = (a: Rect, b: Rect) =>
  Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));

// ---------- analyze ----------

export interface Bbox {
  /** Top-left corner. */
  x: Len;
  y: Len;
  w: Len;
  h: Len;
}

export interface Analysis {
  /**
   * Pairs of tile ids that overlap as drawn (at the display size). Tiles that only
   * overlap at other sizes look fine on screen; they show up as `ambiguous` or as
   * not being a rectangle instead.
   */
  overlaps: [string, string][];
  /** The bounding box, if the same edges bound it at every size checked; otherwise null. */
  bbox: Bbox | null;
  /** No overlaps and no gaps, at every size checked. */
  isRectangle: boolean;
  /** Bounding-box area minus tile area (what's missing to fill the box). Empty if there's no bbox. */
  missingArea: Poly;
  /** A perfect rectangle as drawn, but not when x is a little longer or shorter: it only works for this x. */
  ambiguous: boolean;
}

/** Of some candidate lengths, the one that is smallest (or largest) at every sample, if any. */
function extreme(cands: Len[], samples: Record<Sym, number>[], pick: "min" | "max"): Len | null {
  const better = (a: number, b: number) => (pick === "min" ? a < b - EPS : a > b + EPS);
  for (const c of cands) {
    const ok = samples.every((s) => {
      const v = evaluate(c, s);
      return cands.every((d) => !better(evaluate(d, s), v));
    });
    if (ok) return c;
  }
  return null;
}

/**
 * Checks an arrangement as drawn, and with x a little shorter and longer. It's a
 * rectangle only if, at each size, nothing overlaps and the tiles exactly fill
 * their bounding box. How the tiles look is what counts, not the order they were
 * placed in, so positions are settled first.
 */
export function analyze(placed: readonly Tile[], system: TileSystem): Analysis {
  const tiles = settle(placed, system);
  const samples = nearSizes(system);
  const display = displaySizes(system);
  const overlaps: [string, string][] = [];
  const isRect: boolean[] = [];

  const shown = tiles.map((t) => rectAt(system, t, display));
  for (let i = 0; i < shown.length; i++)
    for (let j = i + 1; j < shown.length; j++)
      if (overlapArea(shown[i], shown[j]) > EPS) overlaps.push([tiles[i].id, tiles[j].id]);

  for (const s of samples) {
    const rects = tiles.map((t) => rectAt(system, t, s));
    let overlapping = false;
    for (let i = 0; i < rects.length && !overlapping; i++)
      for (let j = i + 1; j < rects.length; j++)
        if (overlapArea(rects[i], rects[j]) > EPS) {
          overlapping = true;
          break;
        }
    if (!rects.length || overlapping) {
      isRect.push(false);
      continue;
    }
    const bw = Math.max(...rects.map((r) => r.x1)) - Math.min(...rects.map((r) => r.x0));
    const bh = Math.max(...rects.map((r) => r.y1)) - Math.min(...rects.map((r) => r.y0));
    const area = rects.reduce((a, r) => a + (r.x1 - r.x0) * (r.y1 - r.y0), 0);
    isRect.push(Math.abs(bw * bh - area) < 1e-6);
  }

  let bbox: Bbox | null = null;
  if (tiles.length) {
    const lefts = tiles.map((t) => t.pos.x);
    const tops = tiles.map((t) => t.pos.y);
    const rights = tiles.map((t) => add(t.pos.x, tileSize(system, t).w));
    const bottoms = tiles.map((t) => add(t.pos.y, tileSize(system, t).h));
    const x0 = extreme(lefts, samples, "min");
    const y0 = extreme(tops, samples, "min");
    const x1 = extreme(rights, samples, "max");
    const y1 = extreme(bottoms, samples, "max");
    if (x0 && y0 && x1 && y1) bbox = { x: x0, y: y0, w: sub(x1, x0), h: sub(y1, y0) };
  }

  const all = isRect.every(Boolean);
  return {
    overlaps,
    bbox,
    isRectangle: all && bbox !== null,
    missingArea: bbox ? polySub(multiply(bbox.w, bbox.h), fromTiles(tiles, system)) : {},
    ambiguous: isRect[0] && !all,
  };
}

// ---------- snapping ----------

export interface Dragged {
  /** Id of the tile being moved (left out of the anchors), if it's already on the board. */
  id?: string;
  kind: string;
  rotated: boolean;
}

export interface Anchors {
  x: Len[];
  y: Len[];
}

/** Where a tile's left (top) edge may go: lined up with any edge, by its own left or right side. */
function candidates(tiles: readonly Tile[], dragged: Dragged, system: TileSystem, extra?: Anchors): Anchors {
  const { w, h } = sizeOf(system, dragged.kind, dragged.rotated);
  const xs: Len[] = [ZERO, ...(extra?.x ?? [])];
  const ys: Len[] = [ZERO, ...(extra?.y ?? [])];
  for (const t of tiles) {
    if (t.id === dragged.id) continue;
    const s = tileSize(system, t);
    xs.push(t.pos.x, add(t.pos.x, s.w));
    ys.push(t.pos.y, add(t.pos.y, s.h));
  }
  const uniq = (ls: Len[]) => ls.filter((l, i) => ls.findIndex((m) => equal(l, m)) === i);
  return {
    x: uniq(xs.flatMap((a) => [a, sub(a, w)])),
    y: uniq(ys.flatMap((a) => [a, sub(a, h)])),
  };
}

/** How many (sample, tile) pairs a tile at `pos` would overlap. 0 means it fits for every x. */
function overlapScore(tiles: readonly Tile[], dragged: Dragged, pos: Pos, system: TileSystem): number {
  const probe: Tile = { id: "\0probe", kind: dragged.kind, rotated: dragged.rotated, pos, sign: 1 };
  let n = 0;
  for (const s of sampleSizes(system)) {
    const r = rectAt(system, probe, s);
    for (const o of tiles) if (o.id !== dragged.id && overlapArea(r, rectAt(system, o, s)) > EPS) n++;
  }
  return n;
}

/**
 * Several anchors can land on the same spot on screen: "x" and "5 units" look the
 * same when x is drawn 5 long. Pick the position that overlaps the fewest tiles
 * across all sizes of x, so a tile that looks flush really is flush.
 */
function bestPosition(xs: Len[], ys: Len[], tiles: readonly Tile[], dragged: Dragged, system: TileSystem): Pos {
  let best: Pos = { x: xs[0], y: ys[0] };
  if (xs.length * ys.length === 1) return best;
  let bestScore = Infinity;
  for (const y of ys)
    for (const x of xs) {
      const score = overlapScore(tiles, dragged, { x, y }, system);
      if (score < bestScore) {
        best = { x, y };
        bestScore = score;
      }
    }
  return best;
}

export interface SnapOptions {
  /** Screen pixels per unit square. pointerPx and thresholdPx are measured in the same pixels. Default 1. */
  unitPx?: number;
  /** More lengths to snap to, e.g. the far sides of a target frame. */
  extraAnchors?: Anchors;
}

/**
 * Snaps a dragged tile's top-left corner (pointerPx, relative to the board
 * origin) to the nearest anchor on each axis: the origin, or any edge of a
 * placed tile, met by either side of the dragged tile. Too far from every
 * anchor, it snaps to whole units instead. Always returns exact lengths.
 */
export function snapPosition(
  tiles: readonly Tile[],
  dragged: Dragged,
  pointerPx: { x: number; y: number },
  system: TileSystem,
  thresholdPx = 12,
  { unitPx = 1, extraAnchors }: SnapOptions = {},
): Pos {
  const sizes = displaySizes(system);
  const c = candidates(tiles, dragged, system, extraAnchors);
  /** The nearest anchors on one axis (several, if they coincide on screen), or the nearest whole unit. */
  const nearest = (cands: Len[], px: number): Len[] => {
    const scored = cands.map((l) => ({ l, d: Math.abs(evaluate(l, sizes) * unitPx - px) }));
    const min = Math.min(...scored.map((s) => s.d));
    if (!(min <= thresholdPx + EPS)) return [len({ "1": Math.round(px / unitPx) })];
    return scored.filter((s) => s.d <= min + 1e-6 * unitPx).map((s) => s.l);
  };
  return bestPosition(nearest(c.x, pointerPx.x), nearest(c.y, pointerPx.y), tiles, dragged, system);
}

export type Direction = "left" | "right" | "up" | "down";

/** The next anchor in a direction (for arrow keys), or one unit along if there is none. */
export function stepPosition(
  tiles: readonly Tile[],
  tile: Tile,
  dir: Direction,
  system: TileSystem,
  extraAnchors?: Anchors,
): Pos {
  const sizes = displaySizes(system);
  const c = candidates(tiles, tile, system, extraAnchors);
  const horizontal = dir === "left" || dir === "right";
  const sign = dir === "right" || dir === "down" ? 1 : -1;
  const cur = horizontal ? tile.pos.x : tile.pos.y;
  const v = evaluate(cur, sizes);
  const ahead = (horizontal ? c.x : c.y)
    .map((l) => ({ l, d: (evaluate(l, sizes) - v) * sign }))
    .filter((a) => a.d > EPS)
    .sort((a, b) => a.d - b.d);
  if (!(ahead.length && ahead[0].d <= 1 + EPS)) {
    const next = add(cur, len({ "1": sign }));
    return horizontal ? { x: next, y: tile.pos.y } : { x: tile.pos.x, y: next };
  }
  const tied = ahead.filter((a) => a.d <= ahead[0].d + 1e-6).map((a) => a.l);
  return horizontal
    ? bestPosition(tied, [tile.pos.y], tiles, tile, system)
    : bestPosition([tile.pos.x], tied, tiles, tile, system);
}

/**
 * A spot for a new tile that overlaps nothing (at any sample size) and fits in
 * `bounds` (unit squares), in reading order from the origin. Null if full.
 */
export function findFreeSpot(
  tiles: readonly Tile[],
  dragged: Dragged,
  system: TileSystem,
  bounds: { w: number; h: number },
): Pos | null {
  const sizes = displaySizes(system);
  const samples = sampleSizes(system);
  const { w, h } = sizeOf(system, dragged.kind, dragged.rotated);
  const c = candidates(tiles, dragged, system);
  const grid = (n: number) => Array.from({ length: Math.floor(n) + 1 }, (_, i) => len({ "1": i }));
  const xs = [...c.x, ...grid(bounds.w)];
  const ys = [...c.y, ...grid(bounds.h)];
  const spots: { pos: Pos; x: number; y: number }[] = [];
  for (const y of ys)
    for (const x of xs) {
      const px = evaluate(x, sizes);
      const py = evaluate(y, sizes);
      if (
        px < -EPS ||
        py < -EPS ||
        px + evaluate(w, sizes) > bounds.w + EPS ||
        py + evaluate(h, sizes) > bounds.h + EPS
      )
        continue;
      spots.push({ pos: { x, y }, x: px, y: py });
    }
  spots.sort((a, b) => a.y - b.y || a.x - b.x);
  const probe = (pos: Pos): Tile => ({ id: "\0probe", kind: dragged.kind, rotated: dragged.rotated, pos, sign: 1 });
  for (const s of spots) {
    const t = probe(s.pos);
    const clear = samples.every((sz) => {
      const r = rectAt(system, t, sz);
      return tiles.every((o) => o.id === dragged.id || overlapArea(r, rectAt(system, o, sz)) <= EPS);
    });
    if (clear) return s.pos;
  }
  return null;
}
