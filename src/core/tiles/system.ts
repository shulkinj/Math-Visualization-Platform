import { evaluate, lenOf } from "./len";
import type { Len, Pos, Sym, Tile, TileKind, TileSystem } from "./types";

/** Built-in kinds. Ids are what Counts and Tile.kind use. */
export const KINDS = {
  x2: { id: "x2", w: "x", h: "x", label: "x^2" },
  x: { id: "x", w: "x", h: "1", label: "x" },
  unit: { id: "1", w: "1", h: "1", label: "1" },
  y2: { id: "y2", w: "y", h: "y", label: "y^2" },
  xy: { id: "xy", w: "x", h: "y", label: "xy" },
  y: { id: "y", w: "y", h: "1", label: "y" },
} as const satisfies Record<string, TileKind>;

/** x², x and 1 tiles. x is drawn 5 units long, but arrangements are checked at x = 4.4, 5 and 6.1. */
export const X_TILES: TileSystem = {
  basis: ["x", "1"],
  kinds: [KINDS.x2, KINDS.x, KINDS.unit],
  display: { x: 5 },
  samples: { x: [4.4, 5, 6.1] },
};

/** Adds y², xy and y. y is drawn 3 units long, checked at 2.3, 3 and 3.7. */
export const XY_TILES: TileSystem = {
  basis: ["x", "y", "1"],
  kinds: [KINDS.x2, KINDS.xy, KINDS.y2, KINDS.x, KINDS.y, KINDS.unit],
  display: { x: 5, y: 3 },
  samples: { x: [4.4, 5, 6.1], y: [2.3, 3, 3.7] },
};

export function kindOf(system: TileSystem, id: string): TileKind {
  const k = system.kinds.find((t) => t.id === id);
  if (!k) throw new Error(`Unknown tile kind "${id}"`);
  return k;
}

/** Symbolic width and height, after rotation. */
export function sizeOf(system: TileSystem, kind: string, rotated: boolean): { w: Len; h: Len } {
  const k = kindOf(system, kind);
  const w = lenOf(k.w);
  const h = lenOf(k.h);
  return rotated ? { w: h, h: w } : { w, h };
}

export const tileSize = (system: TileSystem, t: Pick<Tile, "kind" | "rotated">) => sizeOf(system, t.kind, t.rotated);

/** Whether rotating changes anything (squares don't). */
export const canRotate = (system: TileSystem, kind: string) => {
  const k = kindOf(system, kind);
  return k.w !== k.h;
};

/** Symbol sizes as drawn. */
export const displaySizes = (system: TileSystem): Record<Sym, number> => ({ ...system.display, "1": 1 });

/** The same system with some symbols drawn longer or shorter. Arrangements are symbolic, so they carry over. */
export const withDisplay = (system: TileSystem, display: Record<Sym, number>): TileSystem => ({
  ...system,
  display: { ...system.display, ...display },
  samples: Object.fromEntries(
    Object.entries(system.samples).map(([s, vs]) => {
      const k = (display[s] ?? system.display[s]) / system.display[s];
      return [s, vs.map((v) => v * k)];
    }),
  ),
});

/**
 * The drawn sizes first, then each symbol a touch shorter and longer. Lengths that
 * only match by coincidence come apart, but nothing else changes places.
 */
export function nearSizes(system: TileSystem): Record<Sym, number>[] {
  const drawn = displaySizes(system);
  const nudged = (by: number) =>
    Object.fromEntries(
      // A different nudge for each symbol, so that x and y can't match by coincidence either.
      Object.entries(drawn).map(([s, v]) => [s, s === "1" ? 1 : v + by / (1 + system.basis.indexOf(s))]),
    );
  return [drawn, nudged(-0.03), nudged(0.03)];
}

/** One size map per sample. */
export function sampleSizes(system: TileSystem): Record<Sym, number>[] {
  const syms = Object.keys(system.samples);
  const n = syms.length ? Math.min(...syms.map((s) => system.samples[s].length)) : 1;
  return Array.from({ length: n }, (_, i) => ({
    ...Object.fromEntries(syms.map((s) => [s, system.samples[s][i]])),
    "1": 1,
  }));
}

/** Where a length lands on screen, in unit squares. */
export const displayValue = (system: TileSystem, l: Len) => evaluate(l, displaySizes(system));

let counter = 0;
export const newTileId = () => `t${++counter}`;

export const makeTile = (kind: string, pos: Pos, rotated = false, sign: 1 | -1 = 1): Tile => ({
  id: newTileId(),
  kind,
  pos,
  rotated,
  sign,
});
