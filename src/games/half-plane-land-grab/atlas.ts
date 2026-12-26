/**
 * Paints the map on a canvas: the lattice, land as ink washes, gems, flags, zones, and every claim in the reveal.
 * The lattice and the land are painted once onto hidden canvases and copied from there, so a 39 by 39 map with forty
 * players costs two copies a frame. Only what moves is drawn again. Nothing here decides anything.
 */
import {
  boundaryIn,
  boundaryPoints,
  boxShape,
  clipToAll,
  discShape,
  drawnPlane,
  type Frame,
  type Pace,
  type XY,
} from "../../components/board";
import { lerp, smooth } from "../../core/animation";
import type { HalfPlane } from "../../core/math";
import { C, MANIM } from "../../theme/colors";
import { alpha, BOOM_COLOR, colorOf, FLOOD, hatch, initials, NAVY, shapeOf } from "./look";
import { across, FREE, frontierOf, pointAt, type Land, type Point, type ZoneEvent } from "./map";
import type { PlayedClaim, Resolution } from "./resolve";
import type { Show, Span } from "./show";
import type { RosterRow } from "./views";

export interface ShowScene {
  r: Resolution;
  show: Show;
  claims: PlayedClaim[];
  /** Milliseconds since the reveal began. */
  clock: () => number;
}

export interface Scene {
  land: Land;
  /** The map once the round is settled, to change to at the end of a reveal. */
  after?: Land;
  roster: readonly RosterRow[];
  reaches: readonly number[];
  /** This student's group, drawn a little stronger. */
  me?: number;
  /** For each point, how many rivals can reach it. */
  heat?: Uint8Array;
  zone: ZoneEvent | null;
  /** Shade the zone, or leave it to be read. */
  shadeZone: boolean;
  /** Add a pattern to every color. */
  patterns: boolean;
  /** Show dotted circles for how far groups can reach. */
  rings: boolean;
  /** A seat whose name is always written out. */
  selected?: number;
  /** Fences to leave on the map after the reveal. */
  fences?: PlayedClaim[];
  show?: ShowScene;
  /** Unroll the map from the left, once. */
  sweep: boolean;
  calm: boolean;
}

/** Room around the map in the hidden canvases, in squares. */
const PAD = 1;
const SIZES = [12, 20, 32, 48];
const part = (t: number, { from, to }: Span) =>
  to <= from ? (t >= to ? 1 : 0) : Math.max(0, Math.min(1, (t - from) / (to - from)));
const TAU = 2 * Math.PI;
/** Different for every point, always the same for one. For looks only. */
const wobble = (i: number) => ((i * 2654435761) >>> 0) / 2 ** 32;

function blank(half: number, px: number) {
  const c = document.createElement("canvas");
  c.width = c.height = Math.ceil((across(half) + 2 * PAD) * px);
  const g = c.getContext("2d")!;
  /** The middle of a point. */
  const at = ([x, y]: Point | XY): [number, number] => [(x + half + 0.5 + PAD) * px, (half - y + 0.5 + PAD) * px];
  return { c, g, at };
}

function paintLattice(half: number, px: number) {
  const { c, g, at } = blank(half, px);
  const line = (a: XY, b: XY) => (g.moveTo(...at(a)), g.lineTo(...at(b)));
  const edge = half + 0.5;
  g.fillStyle = "#081226";
  g.fillRect(...at([-edge, edge]), across(half) * px, across(half) * px);
  g.lineWidth = Math.max(1, px / 32);
  g.strokeStyle = alpha(MANIM.BLUE_D, 0.13);
  g.beginPath();
  const cross = (n: number) => {
    line([n, -edge], [n, edge]);
    line([-edge, n], [edge, n]);
  };
  for (let n = -half; n <= half; n++) cross(n);
  g.stroke();
  g.strokeStyle = alpha(MANIM.BLUE_D, 0.26);
  g.beginPath();
  for (let n = -Math.floor(half / 5) * 5; n <= half; n += 5) cross(n);
  g.stroke();
  g.strokeStyle = alpha(C.WHITE, 0.75);
  g.lineWidth = Math.max(1.5, px / 16);
  g.beginPath();
  line([0, -edge], [0, edge]);
  line([-edge, 0], [edge, 0]);
  g.stroke();
  g.strokeStyle = alpha(MANIM.BLUE_B, 0.5);
  g.strokeRect(...at([-edge, edge]), across(half) * px, across(half) * px);
  return c;
}

const gemColor = (value: number) => (value >= 5 ? C.YELLOW : MANIM.TEAL_A);
const gemSize = (value: number) => (value >= 7 ? 0.42 : value >= 5 ? 0.37 : 0.27);

/** A cut diamond: a lit half, a shaded half, and a bright top. */
function gem(g: CanvasRenderingContext2D, x: number, y: number, s: number, value: number) {
  const [a, b, c] = value >= 5 ? [MANIM.YELLOW_A, C.GOLD, MANIM.GOLD_E] : [MANIM.TEAL_A, C.TEAL, MANIM.BLUE_E];
  const face = (color: string, ...p: number[]) => {
    g.fillStyle = color;
    g.beginPath();
    for (let i = 0; i < p.length; i += 2) g.lineTo(x + p[i] * s, y + p[i + 1] * s);
    g.closePath();
    g.fill();
  };
  face(b, -1, -0.25, -0.5, -0.8, 0.5, -0.8, 1, -0.25, 0, 1.05);
  face(c, 1, -0.25, 0.35, -0.25, 0, 1.05);
  face(a, -0.5, -0.8, 0.5, -0.8, 0.35, -0.25, -0.35, -0.25);
  g.strokeStyle = "#000a";
  g.lineWidth = s * 0.12;
  g.beginPath();
  for (const [px, py] of [[-1, -0.25], [-0.5, -0.8], [0.5, -0.8], [1, -0.25], [0, 1.05]]) g.lineTo(x + px * s, y + py * s); // prettier-ignore
  g.closePath();
  g.stroke();
}

function paintLand({ land, roster, me, patterns, heat, reaches, rings }: Scene, px: number) {
  const { half, owner, value } = land;
  const { c, g, at } = blank(half, px);
  const n = across(half);
  const cells = new Map<number, number[]>();
  owner.forEach((o, i) => {
    if (o === FREE) return;
    const list = cells.get(o);
    if (list) list.push(i);
    else cells.set(o, [i]);
  });

  // Free points, and how many rivals could take them.
  g.fillStyle = alpha(C.WHITE, 0.32);
  g.beginPath();
  owner.forEach((o, i) => {
    if (o !== FREE || value[i] > 1) return;
    const [x, y] = at(pointAt(half, i));
    g.moveTo(x + px * 0.07, y);
    g.arc(x, y, px * 0.07, 0, TAU);
  });
  g.fill();
  if (heat)
    for (const [least, opacity] of [[1, 0.1], [2, 0.16], [4, 0.24]]) {
      const more = least === 1 ? 2 : least === 2 ? 4 : Infinity;
      g.strokeStyle = alpha(MANIM.RED_A, opacity);
      g.lineWidth = Math.max(1, px * 0.045);
      g.beginPath();
      heat.forEach((k, i) => {
        if (k < least || k >= more) return;
        const [x, y] = at(pointAt(half, i));
        const s = px / 2;
        g.moveTo(x - s, y + s);
        g.lineTo(x + s, y - s);
        if (k > 1) {
          g.moveTo(x - s, y);
          g.lineTo(x, y - s);
          g.moveTo(x, y + s);
          g.lineTo(x + s, y);
        }
      });
      g.stroke();
    } // prettier-ignore

  for (const [group, list] of cells) {
    const color = colorOf(group);
    const mine = group === me;
    const area = new Path2D();
    for (const i of list) {
      const [x, y] = at(pointAt(half, i));
      area.rect(x - px / 2, y - px / 2, px, px);
    }
    g.fillStyle = alpha(color, mine ? 0.38 : 0.28);
    g.fill(area);
    if (patterns) {
      const p = g.createPattern(hatch(group, "#fff", 0.42), "repeat")!;
      p.setTransform(new DOMMatrix().scale(px / 24));
      g.fillStyle = p;
      g.fill(area);
    }
    // Along the edge of the land: a soft glow inside, then a crisp border.
    const edge = new Path2D();
    const glow = [new Path2D(), new Path2D()];
    for (const i of list) {
      const [x, y] = at(pointAt(half, i));
      const [col, row, s] = [i % n, Math.floor(i / n), px / 2];
      const inset = 0.75;
      const side = (other: number | undefined, dx: number, dy: number) => {
        if (other === group) return;
        const [ex, ey] = [x + dx * (s - inset), y + dy * (s - inset)];
        edge.moveTo(ex - dy * s, ey - dx * s);
        edge.lineTo(ex + dy * s, ey + dx * s);
        [0.32, 0.16].forEach((w, k) =>
          glow[k].rect(
            dx > 0 ? x + s - w * px : x - s,
            dy > 0 ? y + s - w * px : y - s,
            dx ? w * px : px,
            dy ? w * px : px,
          ),
        );
      };
      side(col ? owner[i - 1] : undefined, -1, 0);
      side(col < n - 1 ? owner[i + 1] : undefined, 1, 0);
      side(owner[i - n], 0, 1);
      side(row < n - 1 ? owner[i + n] : undefined, 0, -1);
    }
    g.fillStyle = alpha(color, 0.11);
    for (const p of glow) g.fill(p);
    g.strokeStyle = mine ? C.WHITE : color;
    g.lineWidth = Math.max(1.5, px * (mine ? 0.09 : 0.06));
    g.stroke(edge);
    g.fillStyle = color;
    g.beginPath();
    for (const i of list) {
      if (value[i] > 1) continue;
      const [x, y] = at(pointAt(half, i));
      g.moveTo(x + px * 0.1, y);
      g.arc(x, y, px * 0.1, 0, TAU);
    }
    g.fill();
  }

  if (rings) {
    // Every point on every edge would be hundreds of circles, so each group shows its farthest corners.
    const each = cells.size > 12 ? 1 : 3;
    g.setLineDash([px * 0.08, px * 0.3]);
    g.lineCap = "round";
    g.lineWidth = Math.max(1, px * 0.07);
    for (const group of cells.keys()) {
      // Their own reach is drawn around the claim they're making.
      if (group === me) continue;
      const front = frontierOf(land, group);
      const far = (dx: number, dy: number) =>
        front.reduce<Point | null>((a, p) => (!a || p[0] * dx + p[1] * dy > a[0] * dx + a[1] * dy ? p : a), null);
      const corners = [far(1, 1), far(-1, 0.6), far(0.2, -1)].slice(0, each);
      g.strokeStyle = alpha(colorOf(group), 0.2);
      for (const p of corners) {
        if (!p) continue;
        const [x, y] = at(p);
        g.beginPath();
        g.arc(x, y, reaches[group] * px, 0, TAU);
        g.stroke();
      }
    }
    g.setLineDash([]);
  }

  value.forEach((v, i) => {
    if (v < 2) return;
    const [x, y] = at(pointAt(half, i));
    gem(g, x, y, px * gemSize(v), v);
  });

  roster.forEach(([, group, x, y], seat) => {
    if (x === null || y === null) return;
    flag(g, at([x, y]), px, group, seat);
  });
  return c;
}

/** Home: a flag in the player's shape and their group's color. */
function flag(g: CanvasRenderingContext2D, [x, y]: XY, px: number, group: number, seat: number) {
  g.strokeStyle = C.WHITE;
  g.lineWidth = Math.max(1.5, px * 0.1);
  g.beginPath();
  g.moveTo(x, y + px * 0.4);
  g.lineTo(x, y - px * 0.3);
  g.stroke();
  g.save();
  g.translate(x, y - px * 0.42);
  g.scale(px * 0.46, px * 0.46);
  const shape = new Path2D(shapeOf(seat).path);
  g.fillStyle = colorOf(group);
  g.fill(shape);
  g.lineWidth = 0.22;
  g.strokeStyle = "#000";
  g.stroke(shape);
  g.lineWidth = 0.1;
  g.strokeStyle = "#fff";
  g.stroke(shape);
  g.restore();
}

export class Atlas {
  private lattice: { key: string; c: HTMLCanvasElement } | null = null;
  private sweepFrom: number | null = null;
  private lands = new Map<Land, { key: string; c: HTMLCanvasElement }>();

  private layers(s: Scene, land: Land, unit: number) {
    const px = SIZES.find((s) => s >= unit) ?? SIZES[SIZES.length - 1];
    const key = `${land.half} ${px}`;
    if (this.lattice?.key !== key) this.lattice = { key, c: paintLattice(land.half, px) };
    const mine = `${key} ${s.patterns} ${s.rings} ${s.me} ${!!s.heat} ${s.roster.length} ${s.reaches.join()}`;
    let hit = this.lands.get(land);
    if (hit?.key !== mine) {
      hit = { key: mine, c: paintLand({ ...s, land }, px) };
      // The one before is kept too: a reveal goes from one map to the next.
      if (this.lands.size > 1 && !this.lands.has(land)) this.lands.delete(this.lands.keys().next().value!);
      this.lands.set(land, hit);
    }
    return { lattice: this.lattice.c, land: hit.c };
  }

  paint = (g: CanvasRenderingContext2D, f: Frame, s: Scene): Pace => {
    const { half } = s.land;
    const u = f.unit;
    const at = ([x, y]: XY): [number, number] => [f.width / 2 + (x - f.x) * u, f.height / 2 - (y - f.y) * u];
    const pen: Pen = { g, at, u, f, half, calm: s.calm };
    const t = s.show?.clock() ?? 0;
    const settled = s.show && s.after && t >= s.show.show.settle.to;
    const land = settled ? s.after! : s.land;

    g.fillStyle = NAVY;
    g.fillRect(0, 0, f.width, f.height);
    const layers = this.layers(s, land, u * f.sharp);
    const [x0, y0] = at([-half - 0.5 - PAD, half + 0.5 + PAD]);
    const wide = (across(half) + 2 * PAD) * u;
    g.drawImage(layers.lattice, x0, y0, wide, wide);

    // The map unrolls behind a bright line.
    this.sweepFrom = s.sweep ? (this.sweepFrom ?? f.now) : null;
    const swept = this.sweepFrom === null || s.calm ? 1 : Math.min(1, (f.now - this.sweepFrom) / 3200);
    g.save();
    if (swept < 1) {
      g.beginPath();
      g.rect(x0, y0, wide * smooth(swept), wide);
      g.clip();
    }
    g.drawImage(layers.land, x0, y0, wide, wide);
    g.restore();
    if (swept < 1) {
      const x = x0 + wide * smooth(swept);
      const beam = g.createLinearGradient(x - 60, 0, x + 6, 0);
      beam.addColorStop(0, "transparent");
      beam.addColorStop(0.9, alpha(MANIM.BLUE_B, 0.5));
      beam.addColorStop(1, C.WHITE);
      g.fillStyle = beam;
      g.fillRect(x - 60, y0, 66, wide);
    }

    if (s.zone && s.shadeZone) zone(pen, s.zone, f.now);
    if (!s.calm && swept >= 1) shimmer(pen, land, f.now);
    if (s.fences) for (const c of s.fences) fence(pen, c, 1, 0.55);
    if (s.show && t < s.show.show.end + 1500) reveal(pen, s, t);
    names(pen, s);
    ticks(pen);
    if (swept < 1 || (s.show && t < s.show.show.end)) return "busy";
    return s.calm ? "still" : "gentle";
  };
}

interface Pen {
  g: CanvasRenderingContext2D;
  at: (p: XY) => [number, number];
  u: number;
  f: Frame;
  half: number;
  calm: boolean;
}

function trace({ g, at }: Pen, shape: readonly XY[]) {
  g.beginPath();
  for (const p of shape) g.lineTo(...at(p));
  g.closePath();
}

// ---------- Always there ----------

function ticks({ g, at, u, f, half }: Pen) {
  const every = u >= 26 ? 1 : u >= 13 ? 2 : u >= 7 ? 5 : 10;
  g.font = `${Math.round(Math.max(11, Math.min(15, u * 0.5)))}px KaTeX_Main, serif`;
  g.fillStyle = alpha(C.WHITE, 0.8);
  g.strokeStyle = alpha(NAVY, 0.9);
  g.lineWidth = 3;
  const label = (n: number, x: number, y: number) => {
    const text = n < 0 ? `−${-n}` : `${n}`;
    g.strokeText(text, x, y);
    g.fillText(text, x, y);
  };
  // The numbers stay in sight when the axis itself is off the edge.
  const [ox, oy] = at([0, 0]);
  const ay = Math.max(2, Math.min(f.height - 18, oy + 3));
  const ax = Math.max(24, Math.min(f.width - 4, ox - 4));
  for (let n = -Math.floor(half / every) * every; n <= half; n += every) {
    if (!n) continue;
    const [x, y] = at([n, n]);
    g.textAlign = "center";
    g.textBaseline = "top";
    if (x > 8 && x < f.width - 8) label(n, x, ay);
    g.textAlign = "right";
    g.textBaseline = "middle";
    if (y > 8 && y < f.height - 20) label(n, ax, y);
  }
}

function names({ g, at, u, f }: Pen, { roster, selected }: Scene) {
  const full = u >= 34;
  g.textAlign = "center";
  g.textBaseline = "top";
  roster.forEach(([name, group, x, y], seat) => {
    if (x === null || y === null) return;
    const [px, py] = at([x, y]);
    if (px < -60 || py < -30 || px > f.width + 60 || py > f.height + 20) return;
    const chosen = seat === selected;
    if (u < 9 && !chosen) return;
    const size = Math.round(Math.max(11, Math.min(16, u * 0.5)));
    g.font = `${chosen ? size + 2 : size}px KaTeX_Main, serif`;
    const text = full || chosen ? name : initials(name);
    const w = g.measureText(text).width + 8;
    const top = py + u * 0.5;
    g.fillStyle = alpha(NAVY, 0.82);
    g.beginPath();
    g.roundRect(px - w / 2, top, w, size + 5, 4);
    g.fill();
    g.fillStyle = chosen ? C.WHITE : colorOf(group);
    g.fillText(text, px, top + 2);
  });
}

/** Light catching a few gems at a time, and the big ones breathing. */
function shimmer({ g, at, u, f }: Pen, land: Land, now: number) {
  land.value.forEach((v, i) => {
    if (v < 3) return;
    const phase = (now / 4200 + wobble(i)) % 1;
    if (v < 5 && phase > 0.14) return;
    const [x, y] = at(pointAt(land.half, i));
    if (x < -u || y < -u || x > f.width + u || y > f.height + u) return;
    if (v >= 5) {
      const beat = 0.5 + 0.5 * Math.sin((now / 1100 + wobble(i)) * TAU);
      g.strokeStyle = alpha(gemColor(v), 0.12 + 0.3 * beat);
      g.lineWidth = 1.5;
      g.beginPath();
      g.arc(x, y, u * (0.44 + 0.08 * beat), 0, TAU);
      g.stroke();
    }
    if (phase <= 0.14) {
      const s = u * 0.3 * Math.sin((phase / 0.14) * Math.PI);
      star(g, x - u * 0.1, y - u * 0.12, s, alpha(C.WHITE, 0.95));
    }
  });
}

function star(g: CanvasRenderingContext2D, x: number, y: number, s: number, color: string) {
  g.fillStyle = color;
  g.beginPath();
  for (let k = 0; k < 8; k++) {
    const r = k % 2 ? s * 0.2 : s;
    g.lineTo(x + r * Math.sin((k * Math.PI) / 4), y - r * Math.cos((k * Math.PI) / 4));
  }
  g.fill();
}

function zone(pen: Pen, z: ZoneEvent, now: number) {
  const { g, at, u, f, half, calm } = pen;
  const shape = clipToAll(boxShape(half + 0.5), z.planes.map(drawnPlane));
  if (shape.length < 3) return;
  const time = calm ? 0 : now;
  const color = z.kind === "flood" ? FLOOD : BOOM_COLOR;
  g.save();
  trace(pen, shape);
  g.clip();
  g.fillStyle = alpha(color, z.kind === "flood" ? 0.3 : 0.16 + (calm ? 0 : 0.05 * Math.sin(now / 700)));
  g.fillRect(0, 0, f.width, f.height);
  if (z.kind === "flood") {
    // Waves, and the slanted lines that mean "nothing here can be claimed".
    g.strokeStyle = alpha(MANIM.BLUE_A, 0.3);
    g.lineWidth = Math.max(1, u * 0.07);
    const [, top] = at([0, half + 0.5]);
    const [, bottom] = at([0, -half - 0.5]);
    for (
      let y = Math.max(top, -20) - ((Math.max(top, -20) - top) % (u * 1.6));
      y < Math.min(bottom, f.height + 20);
      y += u * 1.6
    ) {
      g.beginPath();
      for (let x = -20; x <= f.width + 20; x += 10)
        g.lineTo(x, y + Math.sin(x / (u * 0.9 + 6) + time / 900 + y) * u * 0.2);
      g.stroke();
    }
    g.strokeStyle = alpha(NAVY, 0.35);
    g.lineWidth = Math.max(1, u * 0.1);
    g.beginPath();
    const [left] = at([-half, 0]);
    const gap = u * 1.4;
    for (let x = left - ((left + f.height) / gap) * gap - f.height; x < f.width + f.height; x += gap) {
      g.moveTo(x, f.height);
      g.lineTo(x + f.height, 0);
    }
    g.stroke();
  } else {
    for (let k = 0; k < 26; k++) {
      const life = (time / 5200 + wobble(k + 7)) % 1;
      const [x, y] = at([(wobble(k + 99) * 2 - 1) * half, (wobble(k + 31) * 2 - 1) * half + life * 2]);
      star(g, x, y, u * 0.28 * Math.sin((calm ? 0.5 : life) * Math.PI) + 1, alpha(MANIM.GOLD_A, 0.75));
    }
  }
  g.restore();
  for (const h of z.planes) {
    const line = boundaryIn(shape, drawnPlane(h)) ?? boundaryIn(boxShape(half + 0.5), drawnPlane(h));
    if (line) stroke(pen, line, h, color, 2.5);
  }
}

function stroke({ g, at }: Pen, [a, b]: [XY, XY], h: HalfPlane, color: string, width: number, opacity = 1) {
  g.strokeStyle = alpha(color, opacity);
  g.lineWidth = width;
  g.setLineDash(h.boundary === "dashed" ? [width * 3, width * 2.4] : []);
  g.beginPath();
  g.moveTo(...at(a));
  g.lineTo(...at(b));
  g.stroke();
  g.setLineDash([]);
}

// ---------- The reveal ----------

const discOfClaim = (c: PlayedClaim, half: number, radius = c.reach) =>
  discShape(c.anchor, radius, 48).map(([x, y]): XY => [
    Math.max(-half - 0.5, Math.min(half + 0.5, x)),
    Math.max(-half - 0.5, Math.min(half + 0.5, y)),
  ]);

/** A claim's boundary, drawn outward from the point nearest its anchor. */
function fence(pen: Pen, c: PlayedClaim, done: number, opacity = 1, width = 2.5) {
  const { g, at, u, half, calm } = pen;
  const color = colorOf(c.group);
  const room = discOfClaim(c, half);
  c.planes.forEach((h, k) => {
    const d = drawnPlane(h);
    // The other fence cuts this one off.
    const inside = c.planes.length > 1 ? clipToAll(room, c.planes.filter((_, j) => j !== k).map(drawnPlane)) : room;
    const line = boundaryIn(inside, d);
    if (!line) return;
    const [a, b] = line;
    const len2 = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2 || 1;
    const m = Math.max(
      0,
      Math.min(1, ((c.anchor[0] - a[0]) * (b[0] - a[0]) + (c.anchor[1] - a[1]) * (b[1] - a[1])) / len2),
    );
    const on = (t: number): XY => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];
    const [p, q] = [on(lerp(m, 0, done)), on(lerp(m, 1, done))];
    if (done < 1 && !calm) stroke(pen, [p, q], h, color, width * 3, 0.25 * opacity);
    stroke(pen, [p, q], h, color, width, opacity);
    if (done > 0 && done < 1 && !calm)
      for (const nib of [p, q]) {
        const [x, y] = at(nib);
        const r = Math.max(6, u * 0.55);
        const glow = g.createRadialGradient(x, y, 0, x, y, r);
        glow.addColorStop(0, C.WHITE);
        glow.addColorStop(0.3, alpha(color, 0.9));
        glow.addColorStop(1, alpha(color, 0));
        g.fillStyle = glow;
        g.fillRect(x - r, y - r, 2 * r, 2 * r);
      }
  });
  if (done < 1 || u < 11) return;
  for (const { at: p, included } of boundaryPoints(c.planes, half, { center: c.anchor, radius: c.reach })) {
    g.beginPath();
    g.arc(...at(p), Math.max(2.5, Math.min(6, u * 0.16)), 0, TAU);
    g.fillStyle = included ? alpha(color, opacity) : NAVY;
    g.fill();
    g.strokeStyle = alpha(color, opacity);
    g.lineWidth = 1.5;
    g.stroke();
  }
}

/** Paint spreading out from the anchor. */
function wash(pen: Pen, c: PlayedClaim, spread: number, opacity: number) {
  const { g, half } = pen;
  const shape = clipToAll(discOfClaim(c, half, c.reach * spread + 0.01), c.planes.map(drawnPlane));
  if (shape.length < 3) return;
  trace(pen, shape);
  g.fillStyle = alpha(colorOf(c.group), opacity);
  g.fill();
}

function square({ g, at, u, half }: Pen, i: number, grow = 1) {
  const [x, y] = at(pointAt(half, i));
  const s = u * grow;
  g.fillRect(x - s / 2, y - s / 2, s, s);
}

/** Crossed lines over points nobody won. */
function stalemate({ g, at, u, half, calm }: Pen, cells: readonly number[], now: number, opacity: number) {
  g.lineWidth = Math.max(1, u * 0.07);
  g.beginPath();
  for (const i of cells) {
    const [x, y] = at(pointAt(half, i));
    const s = u * 0.42;
    for (const k of [-0.5, 0, 0.5]) {
      const m = s * (1 - Math.abs(k));
      g.moveTo(x + k * s - m, y + k * s + m);
      g.lineTo(x + k * s + m, y + k * s - m);
      g.moveTo(x + k * s - m, y - k * s - m);
      g.lineTo(x + k * s + m, y - k * s + m);
    }
  }
  g.strokeStyle = alpha(C.WHITE, opacity * (calm ? 0.6 : 0.45 + 0.25 * Math.sin(now / 260)));
  g.stroke();
}

const distance = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);
/** When in its part of the show each point of a won contest changes hands. */
export const DUEL_FLOOD: Span = { from: 1500, to: 2400 };

function reveal(pen: Pen, s: Scene, t: number) {
  const { g, at, u, f, half, calm } = pen;
  const { r, show, claims } = s.show!;
  const drawn = part(t, show.draw);
  const spread = calm ? (t >= show.wash.from ? 1 : 0) : smooth(part(t, show.wash));
  const settling = part(t, show.settle);
  const fade = 1 - part(t, { from: show.settle.from, to: show.settle.from + 900 });
  const duel = show.contests.find((c) => t >= c.from && t < c.to);
  const over = (k: { to: number }) => t >= k.to;

  if (fade > 0) {
    // Reach circles first, so it's clear what the nib is about to cut.
    g.setLineDash([2, 5]);
    g.lineWidth = 1;
    claims.forEach((c) => {
      g.strokeStyle = alpha(colorOf(c.group), 0.4 * fade * part(t, { from: 0, to: 400 }));
      trace(pen, discOfClaim(c, half));
      g.stroke();
    });
    g.setLineDash([]);
    if (spread > 0) claims.forEach((c) => wash(pen, c, spread, 0.2 * fade));
    const eased = calm ? (drawn > 0 ? 1 : 0) : smooth(drawn);
    if (eased > 0) claims.forEach((c) => fence(pen, c, eased, Math.max(0.001, fade)));
  }

  // Everywhere two groups overlap.
  if (r.contests.length && t >= show.flash.from && settling < 1) {
    const p = part(t, show.flash);
    const blink = calm ? 0.4 : p < 1 ? 0.5 + 0.5 * Math.sin(p * 3 * TAU - TAU / 4) : 0.25;
    g.fillStyle = alpha(C.WHITE, 0.5 * blink * Math.max(fade, 0.2));
    for (const c of r.contests)
      if (!show.contests.some((d) => r.contests[d.contest] === c && t >= d.from))
        for (const i of c.cells) square(pen, i, 0.9);
  }

  // Contests already shown keep their result.
  for (const d of show.contests) {
    const c = r.contests[d.contest];
    if (!over(d) || settling >= 1) continue;
    if (c.winner === null) stalemate(pen, c.cells, f.now, 1);
    else {
      g.fillStyle = alpha(colorOf(claims[c.winner].group), 0.55);
      for (const i of c.cells) square(pen, i, 0.94);
    }
  }

  if (duel) {
    const c = r.contests[duel.contest];
    const local = t - duel.from;
    const dim = Math.min(1, local / 350, (duel.to - t) / 250);
    g.fillStyle = alpha(NAVY, 0.62 * dim);
    g.fillRect(0, 0, f.width, f.height);
    const fighters = c.claims.slice(0, 4);
    fighters.forEach((k) => {
      const lost = c.winner !== null && k !== c.winner && local > DUEL_FLOOD.from;
      wash(pen, claims[k], 1, lost ? 0.12 : 0.26);
      fence(pen, claims[k], 1, lost ? 0.45 : 1, lost ? 2 : 3.5);
      const [x, y] = at(claims[k].anchor);
      g.fillStyle = C.WHITE;
      g.beginPath();
      g.arc(x, y, Math.max(3, u * 0.16), 0, TAU);
      g.fill();
    });
    const wait = part(local, DUEL_FLOOD);
    if (c.winner === null) {
      if (wait > 0) stalemate(pen, c.cells, f.now, Math.min(1, wait * 3));
      else {
        g.fillStyle = alpha(C.WHITE, 0.28 + 0.14 * Math.sin(local / 110));
        for (const i of c.cells) square(pen, i, 0.9);
      }
    } else {
      const { anchor, group } = claims[c.winner];
      const away = (i: number) => distance(pointAt(half, i), anchor);
      const near = Math.min(...c.cells.map(away));
      const room = Math.max(1, Math.max(...c.cells.map(away)) - near);
      for (const i of c.cells) {
        const p = calm ? (wait > 0 ? 1 : 0) : Math.max(0, Math.min(1, (wait * 1.5 - (away(i) - near) / room) * 2));
        g.fillStyle = p < 1 ? alpha(C.WHITE, (0.28 + 0.14 * Math.sin(local / 110)) * (1 - p)) : "transparent";
        square(pen, i, 0.9);
        if (p > 0) {
          g.fillStyle = alpha(colorOf(group), 0.75);
          square(pen, i, 0.94 * (1 + 0.25 * Math.sin(p * Math.PI)) * Math.min(1, p * 2));
        }
      }
      if (wait > 0 && wait < 1 && !calm) {
        g.strokeStyle = alpha(colorOf(group), 0.8 * (1 - wait));
        g.lineWidth = 3;
        g.beginPath();
        g.arc(...at(anchor), (near + room * wait * 1.4) * u, 0, TAU);
        g.stroke();
      }
    }
  }

  // Land settles outward from each anchor.
  if (settling > 0 && settling < 1) {
    const total = r.taken.length;
    const wave = (k: PlayedClaim, i: number) => distance(pointAt(half, i), k.anchor) / (k.reach + 1);
    for (const { cell, by } of r.taken) {
      const p = calm ? 1 : Math.max(0, Math.min(1, settling * 3.4 - wave(claims[by], cell) * 1.6));
      if (!p) continue;
      g.fillStyle = alpha(colorOf(claims[by].group), 0.28 + 0.4 * (1 - p));
      square(pen, cell, p < 1 ? 0.5 + 0.5 * p + 0.2 * Math.sin(p * Math.PI) : 1);
    }
    // At most 60 numbers at once, and the valuable ones first.
    const least = total > 60 ? (r.taken.filter((x) => x.value >= 3).length > 60 ? 5 : 3) : 1;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.font = `bold ${Math.round(Math.max(12, Math.min(22, u * 0.7)))}px KaTeX_Main, serif`;
    for (const { cell, by, value } of r.taken) {
      if (value < least) continue;
      const p = Math.max(0, Math.min(1, settling * 1.8 - wave(claims[by], cell) * 0.8));
      if (p <= 0 || p >= 1) continue;
      const [x, y] = at(pointAt(half, cell));
      g.globalAlpha = Math.min(1, 3 * (1 - p));
      g.strokeStyle = NAVY;
      g.lineWidth = 4;
      const up = calm ? 0 : p * u * 1.1;
      g.strokeText(`+${value}`, x, y - up);
      g.fillStyle = value >= 3 ? C.YELLOW : C.WHITE;
      g.fillText(`+${value}`, x, y - up);
    }
    g.globalAlpha = 1;
  }
  if (r.disputed.length && settling > 0) stalemate(pen, r.disputed, f.now, 0.8);

  // Boom points sparkle gold.
  const sparkle = part(t, show.boom);
  if (show.boom.to > show.boom.from && sparkle > 0 && sparkle < 1)
    r.taken.forEach(({ cell }) => {
      if (!s.after || s.after.value[cell] === s.land.value[cell]) return;
      const [x, y] = at(pointAt(half, cell));
      const p = Math.max(0, Math.min(1, sparkle * 1.5 - wobble(cell) * 0.5));
      star(g, x, y, u * (calm ? 0.4 : 0.75 * Math.sin(p * Math.PI)), alpha(C.GOLD, 0.95));
      star(g, x, y, u * (calm ? 0.2 : 0.4 * Math.sin(p * Math.PI)), C.WHITE);
    });
}

/** The whole map in a few pixels, for the corner. */
export const paintMini = (land: Land) => (g: CanvasRenderingContext2D, unit: number, size: number) => {
  g.fillStyle = "#081226";
  g.fillRect(0, 0, size, size);
  land.owner.forEach((o, i) => {
    if (o === FREE && land.value[i] < 3) return;
    const [x, y] = pointAt(land.half, i);
    g.fillStyle = o === FREE ? alpha(gemColor(land.value[i]), 0.7) : alpha(colorOf(o), 0.85);
    const s = o === FREE ? unit * 0.5 : unit;
    g.fillRect(size / 2 + x * unit - s / 2, size / 2 - y * unit - s / 2, s, s);
  });
};
