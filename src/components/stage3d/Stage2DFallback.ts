import {
  add,
  axesOf,
  type BeaconEntity,
  cellToWorld,
  dot,
  halfExtents,
  isFlat,
  lies,
  type MeshEntity,
  middleOf,
  outward,
  type Override,
  type PathEntity,
  pathSegments,
  place,
  type Placed,
  positionOf,
  PRISM,
  project,
  type Quality,
  RAD,
  type Rect,
  rotate,
  scale,
  type Shape,
  type SolidEntity,
  sub,
  tileId,
  type TilesEntity,
  toWorld,
  type Vec3,
  type View,
} from "../../core/engine3d";
import { type Backend, type DrawingStats, type Frame, NO_STATS } from "./backend";
import { BEACON_COLOR, SOLID, TILE } from "./look";
import { drawMark, turnOf } from "./marks";

type Point = readonly [x: number, y: number];

/** The outline around some points, for the shape a turning box makes from above. */
function hull(points: Point[]): Point[] {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const side = (list: Point[]) => {
    const out: Point[] = [];
    for (const p of list) {
      while (out.length > 1) {
        const [a, b] = [out.at(-2)!, out.at(-1)!];
        if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 0) break;
        out.pop();
      }
      out.push(p);
    }
    return out.slice(0, -1);
  };
  return [...side(sorted), ...side(sorted.reverse())];
}

/** The corners of each shape, or enough of its outline to look right. */
const ring = (y: number, r = 0.5): Vec3[] =>
  Array.from({ length: 16 }, (_, i) => [r * Math.cos((i * Math.PI) / 8), y, r * Math.sin((i * Math.PI) / 8)]);
const OUTLINE: Record<Exclude<Shape, "sphere">, readonly Vec3[]> = {
  box: [0, 1, 2, 3, 4, 5, 6, 7].map((i): Vec3 => [i & 1 ? 0.5 : -0.5, i & 2 ? 0.5 : -0.5, i & 4 ? 0.5 : -0.5]),
  prism: PRISM.vertices,
  cylinder: [...ring(-0.5), ...ring(0.5)],
  cone: [...ring(-0.5), [0, 0.5, 0]],
};

/** Draws one viewport's things on a 2D canvas. */
class Pen {
  readonly ctx: CanvasRenderingContext2D;
  readonly view: View;
  readonly rect: Rect;
  /** How big a cell is, in pixels. */
  private readonly cell: number;

  constructor(ctx: CanvasRenderingContext2D, view: View, rect: Rect) {
    [this.ctx, this.view, this.rect] = [ctx, view, rect];
    this.cell = rect.height / 2 / view.halfHeight;
    ctx.lineJoin = "round";
  }

  private at(p: Vec3): Point {
    const { width, height } = this.rect;
    const [x, y] = project(this.view, width / height, p) ?? [9, 9];
    return [((x + 1) / 2) * width, ((1 - y) / 2) * height];
  }

  depth(p: Vec3): number {
    return project(this.view, 1, p)?.[2] ?? 0;
  }

  private outline(points: readonly Point[]): void {
    this.ctx.beginPath();
    for (const [x, y] of points) this.ctx.lineTo(x, y);
    this.ctx.closePath();
  }

  tile(e: TilesEntity, tile: TilesEntity["tiles"][number], whole: Placed, o?: Override): void {
    const { ctx, cell } = this;
    const kind = { ...TILE, ...e.kinds[tile.kind] };
    const top = add(o?.position ?? cellToWorld(tile), whole.position);
    const r = (kind.width / 2) * (o?.scale?.[0] ?? 1);
    const alpha = whole.opacity * (o?.opacity ?? kind.opacity ?? 1);
    if (alpha <= 0) return;
    ctx.globalAlpha = alpha;
    this.outline(([[-r, -r], [r, -r], [r, r], [-r, r]] as const).map(([x, z]) => this.at(add(top, [x, 0, z])))); // prettier-ignore
    ctx.fillStyle = kind.color;
    ctx.fill();
    if (kind.mark) {
      ctx.fillStyle = ctx.strokeStyle = kind.markColor ?? "#FFFFFF";
      drawMark(ctx, kind.mark, ...this.at(top), r * cell, (-turnOf(kind) * Math.PI) / 2 + this.view.yaw * RAD);
    }
    ctx.globalAlpha = alpha * Math.min(1, 0.3 + kind.edgeStrength * 0.7 + (o?.emissive ?? 0));
    this.outline(([[-r, -r], [r, -r], [r, r], [-r, r]] as const).map(([x, z]) => this.at(add(top, [x, 0, z])))); // prettier-ignore
    ctx.strokeStyle = kind.edge;
    ctx.lineWidth = Math.max(1, cell * 0.05);
    ctx.stroke();
  }

  beacon(e: BeaconEntity, p: Placed): void {
    const { ctx, cell } = this;
    const [x, y] = this.at(p.position);
    const r = (e.radius ?? 0.45) * cell;
    ctx.strokeStyle = e.material?.color ?? BEACON_COLOR;
    for (const [size, line, alpha] of [
      [1, 0.1, 0.95],
      [0.55, 0.06, 0.6],
      [1.35, 0.05, 0.25 * p.emissive],
    ]) {
      // prettier-ignore
      ctx.globalAlpha = Math.min(1, p.opacity * alpha);
      ctx.lineWidth = Math.max(1, line * cell);
      ctx.beginPath();
      ctx.arc(x, y, r * size, 0, 2 * Math.PI);
      ctx.stroke();
    }
  }

  path(e: PathEntity, p: Placed): void {
    const { ctx, cell } = this;
    const bright = Math.min(1, p.opacity * p.emissive);
    const segments = pathSegments(e, p);
    if (bright <= 0 || !segments.length) return;
    const wide = (e.width ?? 0.3) * cell;
    ctx.lineCap = "round";
    for (const [color, width, alpha] of [
      [e.material?.color ?? BEACON_COLOR, 0.7, 0.35],
      [e.material?.color ?? BEACON_COLOR, 0.3, 1],
      ["#FFFFFF", 0.1, 0.8],
    ] as const) {
      // prettier-ignore
      ctx.beginPath();
      for (const [a, b] of segments) {
        ctx.moveTo(...this.at(a));
        ctx.lineTo(...this.at(b));
      }
      ctx.globalAlpha = alpha * bright;
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(1, wide * width);
      ctx.stroke();
    }
    ctx.lineCap = "butt";
  }

  /** The faces of a polyhedron that look at us, or the ones that look away. */
  faces(e: MeshEntity, p: Placed, near: boolean): void {
    if (p.opacity <= 0 || (!near && p.opacity >= 1)) return;
    const { ctx, cell, view } = this;
    const look = { ...SOLID, ...e.material };
    const corners = e.vertices.map((v) => toWorld(p, v));
    const middle = middleOf(corners);
    const eye = positionOf(view);
    for (const face of e.faces) {
      const points = face.map((i) => corners[i]);
      const toEye = isFlat(view) ? scale(axesOf(view).forward, -1) : sub(eye, middleOf(points));
      if (dot(outward({ vertices: corners, faces: e.faces }, face, middle), toEye) > 0 !== near) continue;
      this.outline(points.map((c) => this.at(c)));
      ctx.globalAlpha = p.opacity;
      ctx.fillStyle = look.color;
      ctx.fill();
      ctx.globalAlpha = Math.min(1, look.edgeStrength) * (near ? 1 : 0.4);
      ctx.strokeStyle = look.edge;
      ctx.lineWidth = Math.max(1, cell * 0.03);
      ctx.stroke();
    }
  }

  solid(e: SolidEntity, p: Placed, floor: boolean): void {
    const { ctx, cell } = this;
    const size = e.size.map((n, i) => n * p.scale[i]) as unknown as Vec3;
    const look = { ...SOLID, ...e.material };
    const h = halfExtents({ quaternion: p.quaternion, size });
    // Something far below looks smaller, so a fall reads as a fall.
    const shrink = floor ? Math.min(1, Math.max(0.2, 1 + (p.position[1] - h[1]) / 10)) : 1;
    const middle = this.at(p.position);
    const corner = (c: Vec3): Point =>
      this.at(add(p.position, rotate(p.quaternion, c.map((n, k) => n * size[k] * shrink * 0.92) as unknown as Vec3)));
    const shape: Point[] =
      e.shape === "sphere"
        ? ring(0).map(([x, , z]) => [middle[0] + x * size[0] * cell * shrink, middle[1] + z * size[0] * cell * shrink])
        : hull(OUTLINE[e.shape ?? "box"].map(corner));
    if (floor) {
      // Taller things throw a longer shadow.
      const reach = Math.max(0, p.position[1] + h[1]) * 0.12 * cell;
      ctx.globalAlpha = 0.35 * p.opacity;
      ctx.fillStyle = "#000000";
      this.outline(shape.map(([x, y]) => [x + reach, y + reach] as const));
      ctx.fill();
    }
    ctx.globalAlpha = p.opacity;
    ctx.fillStyle = look.color;
    this.outline(shape);
    ctx.fill();
    ctx.strokeStyle = look.edge;
    ctx.lineWidth = Math.max(1.5, cell * 0.07);
    ctx.stroke();
    const box = (e.shape ?? "box") === "box";
    const standing = h[1] > Math.max(h[0], h[2]) * 1.2;
    // A smaller outline on top marks a box that's standing up.
    if (box && floor && standing) {
      this.outline(
        shape.map(([x, y]) => [middle[0] + (x - middle[0]) * 0.72, middle[1] + (y - middle[1]) * 0.72] as const),
      );
      ctx.lineWidth /= 2;
      ctx.stroke();
    }
    if (box && look.mark) {
      ctx.fillStyle = ctx.strokeStyle = look.markColor ?? "#FFFFFF";
      drawMark(
        ctx,
        look.mark,
        ...middle,
        Math.min(h[0], h[2]) * cell * shrink * (standing && floor ? 0.55 : 0.72),
        this.view.yaw * RAD,
      );
    }
  }
}

/**
 * Draws the same viewports from straight above with simple shapes, for computers that can't manage 3D. Each viewport
 * has its own 2D canvas. Timelines, cues, labels and clicks all work as usual. Particles and shimmer are left out.
 */
export class Stage2DFallback implements Backend {
  readonly kind = "2d";
  readonly device = "2D canvas";
  private readonly host: HTMLElement;
  private readonly canvases = new Map<string, HTMLCanvasElement>();
  private readonly floors = new Map<string, { entity: TilesEntity; looks: string; picture: HTMLCanvasElement }>();
  private label = "";
  private describedBy = "";
  private readonly how: CanvasRenderingContext2DSettings;

  /**
   * `onProcessor`: whether the processor should paint. Without a real graphics card that's three times as fast, and
   * with one it's slower.
   */
  constructor(host: HTMLElement, onProcessor: boolean) {
    this.host = host;
    this.how = { willReadFrequently: onProcessor };
  }

  /** Each canvas is sized when it's drawn. */
  resize(): void {}
  setQuality(_quality: Quality): boolean {
    return true;
  }
  loseContext(): void {}
  stats(): DrawingStats {
    return NO_STATS;
  }

  private canvas(id: string, rect: Rect): CanvasRenderingContext2D | null {
    let canvas = this.canvases.get(id);
    if (!canvas) {
      canvas = document.createElement("canvas");
      canvas.setAttribute("role", "img");
      this.canvases.set(id, canvas);
      this.name(canvas, id);
      this.host.append(canvas);
    }
    const scale = Math.min(devicePixelRatio || 1, 1.5);
    const [w, h] = [Math.max(1, Math.round(rect.width * scale)), Math.max(1, Math.round(rect.height * scale))];
    if (canvas.width !== w || canvas.height !== h) [canvas.width, canvas.height] = [w, h];
    Object.assign(canvas.style, { left: `${rect.x}px`, top: `${rect.y}px`, width: `${rect.width}px`, height: `${rect.height}px` }); // prettier-ignore
    canvas.hidden = false;
    const ctx = canvas.getContext("2d", this.how);
    ctx?.setTransform(w / rect.width, 0, 0, h / rect.height, 0, 0);
    return ctx;
  }

  draw(frames: readonly Frame[], clear: boolean): void {
    if (clear) for (const canvas of this.canvases.values()) canvas.hidden = true;
    for (const frame of frames) {
      const ctx = this.canvas(frame.runtime.id, frame.rect);
      if (ctx) this.paint(ctx, frame);
    }
  }

  private paint(ctx: CanvasRenderingContext2D, { runtime, rect, background }: Frame): void {
    runtime.takeDiff();
    const pen = new Pen(ctx, runtime.flatView(), rect);
    const { width, height } = rect;
    const over = runtime.overrides;
    const all = [...runtime.entities.values()];
    const floors = all.filter((e): e is TilesEntity => e.kind === "tiles");
    ctx.globalAlpha = 1;
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, width, height);

    for (const e of floors) this.floor(pen, runtime.id, e, over);
    for (const e of all) if (e.kind === "beacon") pen.beacon(e, place(e, over.get(e.id)));
    // Behind the solids: the far side of a polyhedron, and lines along the floor.
    for (const e of all) if (e.kind === "mesh") pen.faces(e, place(e, over.get(e.id)), false);
    for (const e of all) if (e.kind === "path" && lies(e)) pen.path(e, place(e, over.get(e.id)));
    all
      .filter((e): e is SolidEntity => e.kind === "solid")
      .map((e) => ({ e, p: place(e, over.get(e.id)) }))
      .filter(({ p }) => p.opacity > 0)
      .map((x) => ({ ...x, depth: pen.depth(x.p.position) }))
      .sort((a, b) => b.depth - a.depth)
      .forEach(({ e, p }) => pen.solid(e, p, floors.length > 0));
    for (const e of all) if (e.kind === "mesh") pen.faces(e, place(e, over.get(e.id)), true);
    for (const e of all) if (e.kind === "path" && !lies(e)) pen.path(e, place(e, over.get(e.id)));
    ctx.globalAlpha = 1;
  }

  /** The tiles that aren't moving are kept as a picture, because a computer that needs this is a slow one. */
  private floor(pen: Pen, viewport: string, e: TilesEntity, over: ReadonlyMap<string, Override>): void {
    const whole = place(e, over.get(e.id));
    const moving = over.size ? e.tiles.filter((t) => over.has(tileId(e.id, t))) : [];
    const id = `${viewport}\n${e.id}`;
    const { canvas } = pen.ctx;
    const looks = JSON.stringify([pen.view, canvas.width, canvas.height, whole, moving.map((t) => [t.x, t.y])]);
    let kept = this.floors.get(id);
    if (kept?.entity !== e || kept.looks !== looks) {
      const picture = kept?.picture ?? document.createElement("canvas");
      [picture.width, picture.height] = [canvas.width, canvas.height]; // which also wipes it
      const ctx = picture.getContext("2d", this.how);
      if (!ctx) return;
      ctx.setTransform(pen.ctx.getTransform());
      const other = new Pen(ctx, pen.view, pen.rect);
      const skip = new Set(moving);
      for (const tile of e.tiles) if (!skip.has(tile)) other.tile(e, tile, whole);
      this.floors.set(id, (kept = { entity: e, looks, picture }));
    }
    pen.ctx.globalAlpha = 1;
    pen.ctx.drawImage(kept.picture, 0, 0, pen.rect.width, pen.rect.height);
    for (const tile of moving) pen.tile(e, tile, whole, over.get(tileId(e.id, tile)));
  }

  remove(viewportId: string): void {
    this.canvases.get(viewportId)?.remove();
    this.canvases.delete(viewportId);
    for (const id of this.floors.keys()) if (id.startsWith(`${viewportId}\n`)) this.floors.delete(id);
  }

  show(visible: boolean): void {
    for (const canvas of this.canvases.values()) canvas.hidden = !visible;
  }

  private name(canvas: HTMLCanvasElement, id: string): void {
    canvas.setAttribute("aria-label", this.canvases.size > 1 ? `${this.label}: ${id}` : this.label);
    canvas.setAttribute("aria-describedby", this.describedBy);
  }
  setLabel(label: string, describedBy: string): void {
    [this.label, this.describedBy] = [label, describedBy];
    for (const [id, canvas] of this.canvases) this.name(canvas, id);
  }

  dispose(): DrawingStats {
    for (const id of [...this.canvases.keys()]) this.remove(id);
    return NO_STATS;
  }
}
