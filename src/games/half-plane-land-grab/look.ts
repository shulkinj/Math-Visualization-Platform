/** Colors, patterns and initials. A group has a color and a pattern, and a player has a shape, so color never stands alone. */
import { LOOKS } from "../../components/fx";
import { C, MANIM } from "../../theme/colors";

/** Neighbors in this list are far apart in hue. Fifteen, so with eight shapes the first 120 seats all differ. */
const COLORS = [
  C.BLUE,
  C.ORANGE,
  C.GREEN,
  MANIM.PURPLE_A,
  MANIM.YELLOW_D,
  C.RED,
  MANIM.TEAL_B,
  MANIM.PINK,
  MANIM.GOLD_B,
  MANIM.BLUE_A,
  MANIM.MAROON_B,
  MANIM.GREEN_A,
  C.PURPLE,
  MANIM.TEAL_E,
  MANIM.RED_A,
];
export const colorOf = (group: number) => COLORS[group % COLORS.length];
export const shapeOf = (seat: number) => LOOKS[seat % LOOKS.length];

export const FLOOD = MANIM.BLUE_D;
export const BOOM_COLOR = C.GOLD;
export const NAVY = "#15112a";
/** The map where nobody owns anything yet. */
export const SEA = "#1a1636";

/** "#7BDFF2" at some opacity. */
export const alpha = (hex: string, a: number) =>
  `rgb(${parseInt(hex.slice(1, 3), 16)} ${parseInt(hex.slice(3, 5), 16)} ${parseInt(hex.slice(5, 7), 16)} / ${a})`;

/** "Ava & Ben" is AB, and "Brave Otter" is BO. */
export function initials(name: string): string {
  const words = name.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const last = words[words.length - 1] ?? "";
  // "Student 14" is S14, not S1.
  const letters =
    words.length > 1 ? words[0][0] + (/^\d+$/.test(last) ? last : last[0]) : (words[0] ?? "?").slice(0, 2);
  return letters.toUpperCase();
}

const TILE = 12;
const patterns = new Map<string, HTMLCanvasElement>();
type Draw = (g: CanvasRenderingContext2D) => void;
const lines =
  (...segments: [number, number, number, number][]): Draw =>
  (g) => {
    for (const [a, b, c, d] of segments) {
      g.moveTo(a, b);
      g.lineTo(c, d);
    }
  };
const up: [number, number, number, number][] = [[-2, 14, 14, -2], [-8, 8, 8, -8], [4, 20, 20, 4]]; // prettier-ignore
const down = up.map(([a, b, c, d]) => [TILE - a, b, TILE - c, d] as [number, number, number, number]);
const DRAWS: Draw[] = [
  lines(...up),
  lines([0, 6, 12, 6]),
  lines(...down),
  lines([6, 0, 6, 12]),
  lines(...up, ...down),
  lines([0, 6, 12, 6], [6, 0, 6, 12]),
  (g) => (g.moveTo(8, 6), g.arc(6, 6, 2, 0, 7)),
  lines([0, 3, 12, 3], [0, 8, 12, 8]),
];

/** A tile to repeat over a group's land, for telling groups apart without color. */
export function hatch(group: number, color: string = C.WHITE, opacity = 0.5): HTMLCanvasElement {
  const kind = group % DRAWS.length;
  const key = `${kind} ${color} ${opacity}`;
  let tile = patterns.get(key);
  if (!tile) {
    tile = document.createElement("canvas");
    tile.width = tile.height = TILE;
    const g = tile.getContext("2d")!;
    g.strokeStyle = alpha(color, opacity);
    g.lineWidth = 1.4;
    g.beginPath();
    DRAWS[kind](g);
    g.stroke();
    patterns.set(key, tile);
  }
  return tile;
}
