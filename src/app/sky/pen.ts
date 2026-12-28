import { MANIM } from "../../theme/colors";
import { cross, dot, type V3 } from "./math";

export const HUE = { cyan: MANIM.BLUE_C, peach: MANIM.GOLD_C, lilac: MANIM.PURPLE_C, butter: MANIM.YELLOW_C, mint: MANIM.GREEN_C, star: MANIM.WHITE, night: MANIM.BLACK };

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
export const tint = (hex: string, alpha: number) => `rgba(${rgb(hex).join()},${alpha.toFixed(3)})`;

/** A color part-way along a list of colors that joins up at the ends. `u` can be any number. */
export function wheel(hexes: string[], u: number): string {
  const at = (((u % 1) + 1) % 1) * hexes.length;
  const [a, b] = [rgb(hexes[Math.floor(at) % hexes.length]!), rgb(hexes[(Math.floor(at) + 1) % hexes.length]!)];
  return `#${a.map((x, i) => Math.round(x + (b[i]! - x) * (at % 1)).toString(16).padStart(2, "0")).join("")}`;
}

/** A point on the picture. `depth` is bigger when it's closer. */
export interface Dot { x: number; y: number; depth: number; scale: number }
export type Camera = (p: V3) => Dot;

/** Looks at the origin, with z upwards. `yaw` walks round it and `pitch` looks down on it. */
export function camera(yaw: number, pitch: number, size = 1): Camera {
  const [cy, sy, cp, sp] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch)];
  return ([a, b, c]) => {
    const [x, y, z] = [(a * cy - b * sy) * size, (a * sy + b * cy) * size, c * size];
    const depth = -y * cp + z * sp;
    const scale = 5 / Math.max(0.5, 5 - depth);
    return { x: x * scale, y: -(z * cp + y * sp) * scale, depth, scale };
  };
}

export interface Quad { at: [Dot, Dot, Dot, Dot]; color: string; alpha: number; depth: number; light: number }

/**
 * Draws in units where the picture reaches 1 from its middle. The slight softness comes from drawing lines twice, wide
 * and faint and then thin, because the browser's own blur is slow.
 */
export class Pen {
  readonly ctx: CanvasRenderingContext2D;
  /** One screen pixel. */
  readonly px: number;

  constructor(ctx: CanvasRenderingContext2D, px: number) {
    this.ctx = ctx;
    this.px = px;
  }

  path(points: { x: number; y: number }[], closed = false) {
    this.ctx.beginPath();
    points.forEach((p, i) => (i ? this.ctx.lineTo(p.x, p.y) : this.ctx.moveTo(p.x, p.y)));
    if (closed) this.ctx.closePath();
  }

  line(points: { x: number; y: number }[], color: string, { width = 1.4, alpha = 1, glow = 0, closed = false } = {}) {
    if (alpha <= 0.004) return;
    this.path(points, closed);
    if (glow) {
      this.ctx.strokeStyle = tint(color, alpha * 0.07 * glow);
      this.ctx.lineWidth = width * 4 * this.px;
      this.ctx.stroke();
    }
    this.ctx.strokeStyle = tint(color, alpha);
    this.ctx.lineWidth = width * this.px;
    this.ctx.stroke();
  }

  /** A point of light. */
  light(p: { x: number; y: number }, color: string, radius = 3, alpha = 1, spread = 3) {
    if (alpha <= 0.004) return;
    const r = radius * this.px;
    const halo = this.ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * spread);
    halo.addColorStop(0, tint(color, alpha * 0.22));
    halo.addColorStop(1, tint(color, 0));
    this.ctx.fillStyle = halo;
    this.ctx.fillRect(p.x - r * spread, p.y - r * spread, r * spread * 2, r * spread * 2);
    this.dot(p, color, radius, alpha);
  }

  dot(p: { x: number; y: number }, color: string, radius = 3, alpha = 1) {
    this.ctx.fillStyle = tint(color, alpha);
    this.ctx.beginPath();
    this.ctx.arc(p.x, p.y, radius * this.px, 0, 7);
    this.ctx.fill();
  }

  /** Cuts a surface into quads. `color` is given each quad's place, and which side of it faces us. */
  surface(see: Camera, rows: number, cols: number, at: (row: number, col: number) => V3 | null, color: (row: number, front: boolean) => string, alpha = 0.5): Quad[] {
    const points = Array.from({ length: rows + 1 }, (_, i) => Array.from({ length: cols + 1 }, (_, j) => at(i / rows, j / cols)));
    const seen = points.map((row) => row.map((p) => p && see(p)));
    const quads: Quad[] = [];
    for (let i = 0; i < rows; i++)
      for (let j = 0; j < cols; j++) {
        const [a, b, c, d] = [points[i]![j], points[i + 1]![j], points[i + 1]![j + 1], points[i]![j + 1]];
        if (!a || !b || !c || !d) continue;
        const [p, q, r, s] = [seen[i]![j]!, seen[i + 1]![j]!, seen[i + 1]![j + 1]!, seen[i]![j + 1]!];
        const diagonals = [c.map((x, k) => x - a[k]!), d.map((x, k) => x - b[k]!)] as [V3, V3];
        const normal = cross(...diagonals);
        const size = Math.hypot(...normal) || 1;
        const front = (r.x - p.x) * (s.y - q.y) - (r.y - p.y) * (s.x - q.x) > 0;
        // Light from above and to one side, the same for both sides of the surface.
        const light = Math.abs(dot(normal, [0.35, -0.55, 0.76])) / size;
        quads.push({ at: [p, q, r, s], color: color(i / rows, front), alpha, light, depth: (p.depth + q.depth + r.depth + s.depth) / 4 });
      }
    return quads;
  }

  /** Paints quads from back to front, as tinted glass. */
  paint(quads: Quad[]) {
    quads.sort((a, b) => a.depth - b.depth);
    this.ctx.lineWidth = 0.7 * this.px;
    for (const { at, color, alpha, light } of quads) {
      this.path(at, true);
      this.ctx.fillStyle = tint(HUE.night, alpha * 0.75);
      this.ctx.fill();
      this.ctx.fillStyle = this.ctx.strokeStyle = tint(color, alpha * (0.22 + 0.78 * light ** 1.5));
      this.ctx.fill();
      this.ctx.stroke();
    }
  }
}
