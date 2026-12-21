import { displayValue, sizeOf, type TileSystem } from "../../core/tiles";
import { C } from "../../theme/colors";

/** User units per unit square in the board's SVG. The viewBox is 32 × 18 unit squares (16:9). */
export const UNIT = 40;

/** Board regions, in unit squares. Overlays can line up with these (e.g. as percentages of the stage). */
export const BOARD = {
  w: 32,
  h: 18,
  /** Where tiles are built; its top-left corner is the origin of every tile position. */
  build: { x: 2.6, y: 4.9, w: 20.2, h: 12.7 },
  /** The pool of tiles to drag from. */
  tray: { x: 23.4, y: 3.6, w: 8, h: 9.4 },
} as const;

/** Manim colours per tile kind: x² blue, x green, 1 yellow, y² teal, xy red, y gold. */
export const TILE_COLORS: Readonly<Record<string, string>> = {
  x2: C.BLUE,
  x: C.GREEN,
  "1": C.YELLOW,
  y2: C.TEAL,
  xy: C.RED,
  y: C.GOLD,
};

export const tileColor = (kind: string) => TILE_COLORS[kind] ?? C.GREY;

export interface TrayItemLayout {
  kind: string;
  /** Top-left and size of the drawn tile, in SVG user units. */
  x: number;
  y: number;
  w: number;
  h: number;
  /** Drawn size ÷ real size. */
  scale: number;
}

/** Stacks one tile of each kind in a rectangle (user units), shrinking them all if they don't fit. */
export function trayLayout(system: TileSystem, rect: { x: number; y: number; w: number; h: number }): TrayItemLayout[] {
  const gap = 0.7 * UNIT;
  const countW = 2 * UNIT;
  const sizes = system.kinds.map((k) => {
    const s = sizeOf(system, k.id, false);
    return { kind: k.id, w: displayValue(system, s.w) * UNIT, h: displayValue(system, s.h) * UNIT };
  });
  const totalH = sizes.reduce((a, s) => a + s.h, 0) + gap * (sizes.length - 1);
  const maxW = Math.max(...sizes.map((s) => s.w));
  const scale = Math.min(1, rect.h / totalH, (rect.w - countW) / maxW);
  let y = rect.y + Math.max(0, (rect.h - totalH * scale) / 2) * 0.3;
  return sizes.map((s) => {
    const item = { kind: s.kind, x: rect.x, y, w: s.w * scale, h: s.h * scale, scale };
    y += s.h * scale + gap * scale;
    return item;
  });
}
