import { DIRECTIONS, type Mark, type Material } from "../../core/engine3d";

type Draw = (ctx: CanvasRenderingContext2D) => void;

const polygon =
  (corners: number, radius: number, inner = radius, turn = -Math.PI / 2): Draw =>
  (ctx) => {
    ctx.beginPath();
    for (let i = 0; i < corners; i++) {
      const [r, a] = [i % 2 ? inner : radius, turn + (i / corners) * 2 * Math.PI];
      ctx.lineTo(r * Math.cos(a), r * Math.sin(a));
    }
    ctx.fill();
  };
const lines =
  (width: number, ...list: [number, number][][]): Draw =>
  (ctx) => {
    ctx.lineWidth = width;
    ctx.beginPath();
    for (const points of list) points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.stroke();
  };
const round =
  (radius: number, width = 0): Draw =>
  (ctx) => {
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, 2 * Math.PI);
    if (width) ctx.lineWidth = width;
    if (width) ctx.stroke();
    else ctx.fill();
  };
const all =
  (...list: Draw[]): Draw =>
  (ctx) =>
    list.forEach((f) => f(ctx));

/** Every mark, in a square from -1 to 1 with y down, pointing up. The caller picks the color. */
const DRAW: Record<Mark, Draw> = {
  circle: round(0.62),
  square: (ctx) => ctx.fillRect(-0.56, -0.56, 1.12, 1.12),
  triangle: (ctx) => {
    ctx.translate(0, 0.16);
    polygon(3, 0.8)(ctx);
  },
  diamond: polygon(4, 0.8, 0.52),
  star: polygon(10, 0.82, 0.35),
  plus: lines(0.4, [[-0.68, 0], [0.68, 0]], [[0, -0.68], [0, 0.68]]), // prettier-ignore
  moon: (ctx) => {
    ctx.beginPath();
    ctx.arc(-0.05, 0, 0.7, 0.32 * Math.PI, 1.68 * Math.PI);
    ctx.arc(0.32, 0, 0.58, 1.6 * Math.PI, 0.4 * Math.PI, true);
    ctx.fill();
  },
  // Hollow, so it can't be taken for the circle.
  hexagon: (ctx) => {
    ctx.beginPath();
    for (let i = 0; i < 6; i++) ctx.lineTo(0.62 * Math.sin((i * Math.PI) / 3), -0.62 * Math.cos((i * Math.PI) / 3));
    ctx.closePath();
    ctx.lineWidth = 0.28;
    ctx.stroke();
  },
  arrow: lines(0.24, [[0, 0.62], [0, -0.5]], [[-0.48, -0.08], [0, -0.6], [0.48, -0.08]]), // prettier-ignore
  // One and a bit, so that sliding tiles join up.
  chevrons: lines(0.2, ...[-1.5, -0.5, 0.5, 1.5].map((y): [number, number][] => [[-0.5, y + 0.5], [0, y], [0.5, y + 0.5]])), // prettier-ignore
  hatch: lines(0.16, ...[-2, -1.5, -1, -0.5, 0, 0.5, 1, 1.5, 2].map((x): [number, number][] => [[x - 1, 1], [x + 1, -1]])), // prettier-ignore
  cracks: lines(
    0.07,
    [[-1, -0.3], [-0.55, -0.16], [-0.2, -0.32], [0.1, 0.02], [0.52, -0.1], [1, -0.3]], // prettier-ignore
    [[0.3, -1], [0.16, -0.62], [-0.2, -0.32]], // prettier-ignore
    [[0.1, 0.02], [-0.04, 0.42], [0.3, 0.7], [0.3, 1]], // prettier-ignore
    [[-0.04, 0.42], [-0.5, 0.56], [-0.72, 0.86]], // prettier-ignore
    [[0.52, -0.1], [0.72, 0.3]], // prettier-ignore
  ),
  target: all(round(0.7, 0.12), round(0.4, 0.12), round(0.14)),
  swirl: (ctx) => {
    ctx.lineWidth = 0.14;
    for (const start of [0, Math.PI]) {
      ctx.beginPath();
      for (let i = 0; i <= 40; i++) {
        const [r, a] = [0.08 + (i / 40) * 0.68, start + (i / 40) * 1.5 * Math.PI];
        ctx.lineTo(r * Math.cos(a), r * Math.sin(a));
      }
      ctx.stroke();
    }
  },
  split: (ctx) => {
    ctx.fillRect(-0.78, -0.32, 0.64, 0.64);
    ctx.fillRect(0.14, -0.32, 0.64, 0.64);
  },
  bolt: (ctx) => {
    ctx.beginPath();
    for (const [x, y] of [[0.2, -0.8], [-0.46, 0.12], [-0.04, 0.12], [-0.2, 0.8], [0.46, -0.14], [0.04, -0.14]]) ctx.lineTo(x, y); // prettier-ignore
    ctx.fill();
  },
};

/** Draws a mark in the middle of `(x, y)`, reaching `half` each way, turned by `angle` radians on the screen. */
export function drawMark(
  ctx: CanvasRenderingContext2D,
  mark: Mark,
  x: number,
  y: number,
  half: number,
  angle = 0,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.rect(-half, -half, 2 * half, 2 * half);
  ctx.clip();
  ctx.scale(half, half);
  ctx.lineCap = "butt";
  ctx.lineJoin = "round";
  DRAW[mark](ctx);
  ctx.restore();
}

/** Quarter turns counterclockwise from north. */
export const turnOf = ({ facing }: Pick<Material, "facing">): number => (facing ? DIRECTIONS.indexOf(facing) - 1 : 0);
