/** Colors, and a mark for each color so that color never stands alone. */
import { colorOf } from "../../components/fx";
import { C, MANIM } from "../../theme/colors";

export const WILD_COLOR = MANIM.GREY_B;
const INK = C.BG;

type Pen = CanvasRenderingContext2D;
type Mark = (g: Pen, x: number, y: number, s: number) => void;
const bar: Mark = (g, x, y, s) => g.fillRect(x, y + s * 0.38, s, s * 0.24);
const post: Mark = (g, x, y, s) => g.fillRect(x + s * 0.38, y, s * 0.24, s);
const slash = (g: Pen, x: number, y: number, s: number, down: boolean) => {
  g.lineWidth = s * 0.22;
  g.beginPath();
  g.moveTo(x + s * 0.12, y + s * (down ? 0.12 : 0.88));
  g.lineTo(x + s * 0.88, y + s * (down ? 0.88 : 0.12));
  g.stroke();
};

/** Plain, then seven that can be told apart even when a cell is only a few pixels wide. */
const MARKS: (Mark | null)[] = [
  null,
  (g, x, y, s) => g.fillRect(x + s * 0.3, y + s * 0.3, s * 0.4, s * 0.4),
  bar,
  post,
  (g, x, y, s) => slash(g, x, y, s, false),
  (g, x, y, s) => (bar(g, x, y, s), post(g, x, y, s)),
  (g, x, y, s) => slash(g, x, y, s, true),
  (g, x, y, s) => (slash(g, x, y, s, true), slash(g, x, y, s, false)),
];

/** One live cell. `group` is null for a wild cell, which is always hollow. */
export function paintCell(g: Pen, group: number | null, patterns: boolean, x: number, y: number, s: number) {
  const box = (inset: number) => {
    g.beginPath();
    if (s >= 7) g.roundRect(x + inset, y + inset, s - 2 * inset, s - 2 * inset, s * 0.24);
    else g.rect(x + inset, y + inset, s - 2 * inset, s - 2 * inset);
  };
  if (group === null) {
    const line = Math.max(1, s * 0.16);
    g.strokeStyle = WILD_COLOR;
    g.lineWidth = line;
    box(line / 2);
    g.stroke();
    return;
  }
  g.fillStyle = colorOf(group);
  box(0);
  g.fill();
  const mark = patterns && MARKS[group % MARKS.length];
  if (!mark) return;
  g.fillStyle = g.strokeStyle = INK;
  mark(g, x, y, s);
}
