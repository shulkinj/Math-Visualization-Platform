import { dance } from "./hopfDance";
import * as m from "./math";
import type { V3 } from "./math";
import { camera, HUE, Pen, tint, wheel, type Dot } from "./pen";

export interface Scene {
  id: string;
  name: string;
  /** The English Wikipedia page that explains it. */
  wiki: string;
  /** A time, in seconds, when it looks good standing still. */
  still: number;
  /** Draws the moment `t`, in seconds. The same `t` always gives the same picture. */
  draw: (pen: Pen, t: number) => void;
}

const { sin, cos, PI, abs } = Math;
const { TAU, clamp, ease, lerp } = m;
const span = (n: number, f: (u: number, i: number) => Dot) => Array.from({ length: n + 1 }, (_, i) => f(i / n, i));
/** Where `t` is in a loop of `length` seconds, from 0 to 1. */
const loop = (t: number, length: number) => (((t / length) % 1) + 1) % 1;
/** Fainter further away. */
const haze = (depth: number, far = 0.25) => clamp(0.62 + depth * 0.42, far, 1);
const once = <T,>(make: () => T) => {
  let made: T | undefined;
  return () => (made ??= make());
};

/** Fades everything drawn so far to nothing, between two distances from the middle. */
function vignette(ctx: CanvasRenderingContext2D, from: number, to: number) {
  const edge = ctx.createRadialGradient(0, 0, from, 0, 0, to);
  edge.addColorStop(0, "#000");
  edge.addColorStop(1, "#0000");
  ctx.globalCompositeOperation = "destination-in";
  ctx.fillStyle = edge;
  ctx.fillRect(-3, -3, 6, 6);
  ctx.globalCompositeOperation = "source-over";
}

/* ---- Dirac belt trick ---- */
const CUBE: V3[] = [1, -1].flatMap((x) => [1, -1].flatMap((y) => [1, -1].map((z): V3 => [x, y, z])));
const belt: Scene = {
  id: "belt",
  name: "Dirac belt trick",
  wiki: "Plate_trick",
  still: 3.4,
  draw(pen, t) {
    const see = camera(0.5 + t * 0.02, 0.42, 0.98);
    const angle = (t / 14) * 2 * TAU; // 14 seconds for the two turns that undo the belts
    const core = 0.2;
    const arms: { out: V3; wide: V3; colors: [string, string] }[] = ([[1, 0, 0], [0, 1, 0], [0, 0, 1]] as V3[]).flatMap((axis, i) =>
      [1, -1].map((sign) => ({
        out: axis.map((x) => x * sign) as V3,
        wide: [axis[2], axis[0], axis[1]] as V3,
        colors: ([[HUE.cyan, HUE.lilac], [HUE.peach, HUE.lilac], [HUE.butter, HUE.lilac]] as [string, string][])[i]!,
      })),
    );
    const place = (out: V3, wide: V3, s: number, side: number): V3 => {
      const r = lerp(core, 1, s);
      const p = out.map((x, k) => x * r + wide[k]! * side) as V3;
      return m.beltTurn(p, ease(s, 0.02, 0.98), angle);
    };
    const quads = arms.flatMap(({ out, wide, colors }) =>
      pen.surface(see, 46, 1, (u, v) => place(out, wide, u, (v - 0.5) * 0.17), (_, front) => colors[front ? 0 : 1], 0.92));
    const corners = CUBE.map((c) => m.beltTurn(c.map((x) => x * core * 0.72) as V3, 0, angle));
    for (const axis of [0, 1, 2])
      for (const sign of [1, -1]) {
        const face = CUBE.flatMap((c, i) => (c[axis] === sign ? [corners[i]!] : []));
        quads.push(...pen.surface(see, 1, 1, (u, v) => face[u * 2 + v]!, () => HUE.star, 1));
      }
    pen.paint(quads);
    for (const { out, wide } of arms) {
      const p = see(out);
      pen.line([-0.13, 0.13].map((side) => see(out.map((x, k) => x + wide[k]! * side) as V3)), HUE.star, { width: 2.5, alpha: haze(p.depth), glow: 1 });
    }
  },
};

/* ---- 4D shapes ---- */
function fourD(id: string, name: string, wiki: string, make: () => m.Polytope, eye: number, size: number, colors: string[]): Scene {
  const shape = once(make);
  return {
    id, name, wiki, still: 4,
    draw(pen, t) {
      const see = camera(t * 0.05, 0.35, size);
      const { points, edges } = shape();
      const seen = points.map((p) => {
        const [x, y, z, w] = m.turn4(p, t * 0.26, t * 0.13);
        const k = 1 / (eye - w); // perspective, from a point in the fourth dimension
        return { ...see([x * k, y * k, z * k]), w };
      });
      const { ctx } = pen;
      ctx.globalCompositeOperation = "lighter";
      for (const [i, j] of edges) {
        const [a, b] = [seen[i]!, seen[j]!];
        const w = (a.w + b.w) / 2;
        // Color shows the fourth direction: one end of the list is near us in it, the other far.
        pen.line([a, b], wheel(colors, clamp((w + 1) / 2, 0, 0.999) * (1 - 1 / colors.length)), { width: lerp(0.9, 2.3, (w + 1) / 2), alpha: lerp(0.35, 0.95, (w + 1) / 2) * haze((a.depth + b.depth) / 2, 0.5), glow: 1 });
      }
      for (const p of seen) pen.light(p, HUE.star, lerp(1.4, 3.2, (p.w + 1) / 2), lerp(0.4, 0.95, (p.w + 1) / 2));
    },
  };
}

/* ---- Möbius strip, glued and cut ---- */
const mobius: Scene = {
  id: "mobius",
  name: "Möbius strip",
  wiki: "Möbius_strip",
  still: 17,
  draw(pen, t) {
    const u = loop(t, 36);
    const bend = ease(u, 0.03, 0.25);
    const knife = ease(u, 0.36, 0.56) * PI; // once round the middle
    const open = ease(u, 0.6, 0.86);
    const fade = ease(u, 0, 0.03) * (1 - ease(u, 0.965, 1));
    const [thin, wide] = [0.03, 0.4];
    const low = lerp(thin, 1.13, open);
    const see = camera(0.55 + t * 0.09, lerp(0.5, 0.3, open), lerp(lerp(0.3, 0.7, ease(bend, 0.5, 1)), 0.66, open));
    const exact = ease(u, 0.25, 0.34); // from paper to the surface in 4D
    // `h` goes twice round, so between them, both halves of the strip's width are covered.
    const at = (h: number, sigma: number): V3 => {
      const lap = h >= PI ? 1 : 0;
      const paper = m.paperStrip(2 * h - lap * TAU, lap ? -sigma : sigma, bend);
      return exact === 0 ? paper : m.lerp3(paper, m.mobius(h, sigma, (open * PI) / 2), exact);
    };
    pen.ctx.globalAlpha *= fade;
    const cut = (h: number) => (knife >= PI ? true : h % PI < knife);
    const edge = (h: number) => low + (cut(h) ? 0.012 : -thin);
    // The two laps are separate pieces until they're one band, so that flat paper has ends.
    const half = PI - 1e-6;
    const laps = [0, 1].map((lap) => (s: number) => lap * PI + s * half);
    const top = low + wide - thin;
    pen.paint(laps.flatMap((lap) =>
      pen.surface(see, 84, 4, (s, v) => at(lap(s), lerp(edge(lap(s)), top, v)), (s) => wheel([HUE.lilac, HUE.cyan], (s + (lap(0) ? 1 : 0)) / 2), 0.74)));
    for (const lap of laps) {
      pen.line(span(110, (s) => see(at(lap(s), top))), HUE.butter, { width: 1.8, alpha: 0.9, glow: 1 });
      if (knife > 0.01) pen.line(span(90, (s) => see(at(lap((s * knife) / PI), edge(0)))), HUE.peach, { width: 1.8, alpha: 0.95, glow: 1 });
    }
    if (knife > 0.01 && knife < PI) pen.light(see(at(knife, 0)), HUE.star, 4);
    if (bend < 1) for (const end of [0, half]) pen.line([see(at(end, top)), see(at(PI + end, top))], HUE.butter, { width: 1.8, alpha: 0.9 });
  },
};

/* ---- Klein bottle, cut into two Möbius strips ---- */
const klein: Scene = {
  id: "klein",
  name: "Klein bottle",
  wiki: "Klein_bottle",
  still: 15,
  draw(pen, t) {
    const u = loop(t, 30);
    const knife = ease(u, 0.15, 0.4) * 2 * TAU; // the cut goes round twice
    const apart = ease(u, 0.42, 0.6) * (1 - ease(u, 0.8, 0.98));
    const see = camera(t * 0.12, lerp(0.75, 0.4, apart), lerp(0.62, 0.56, apart));
    const at = (a: number, v: number, half: number): V3 => {
      const [x, y, z] = m.klein(a, v);
      return [x, y, z + half * apart * 0.75];
    };
    const quads = [1, -1].flatMap((half) =>
      pen.surface(see, 64, 10, (a, v) => at(a * TAU, (half > 0 ? 0 : PI) + (v - 0.5) * PI, half), () => (half > 0 ? HUE.cyan : HUE.peach), 0.5));
    pen.paint(quads);
    const shown = u > 0.8 ? 2 * TAU * (1 - ease(u, 0.9, 1)) : knife;
    if (shown > 0.01)
      for (const half of apart > 0 ? [1, -1] : [1]) {
        // Crossing from one end of u to the other turns the cut line upside down, which the formula does by itself.
        pen.line(span(200, (s) => see(at(s * shown, PI / 2, half))), HUE.butter, { width: 1.8, alpha: 0.95, glow: 1 });
      }
    if (knife > 0.01 && knife < 2 * TAU) pen.light(see(at(knife, PI / 2, 1)), HUE.star, 4);
  },
};

/* ---- Fractal tree ---- */
const tree: Scene = {
  id: "tree",
  name: "Fractal tree",
  wiki: "Fractal_canopy",
  still: 17,
  draw(pen, t) {
    const u = loop(t, 40);
    const levels = 11;
    const grown = levels * (ease(u, 0, 0.36) - ease(u, 0.93, 1));
    // Once it has grown, only one number changes: the angle between branches.
    const spread = lerp(0.36, PI / 2, ease(u, 0.38, 0.6)) - lerp(0, PI / 2 - 0.36, ease(u, 0.68, 0.9));
    const sway = 0.035 * sin(t * 0.7);
    const paths = Array.from({ length: levels }, () => new Path2D());
    const tips = new Path2D();
    const leaf = 0.8 * pen.px;
    const branch = (x: number, y: number, angle: number, length: number, level: number) => {
      const part = clamp(grown - level);
      if (part === 0) return;
      const [a, b] = [x + sin(angle) * length * part, y - cos(angle) * length * part];
      paths[level]!.moveTo(x, y);
      paths[level]!.lineTo(a, b);
      if (level === levels - 1 || part < 1) return void tips.rect(a - leaf, b - leaf, leaf * 2, leaf * 2);
      branch(a, b, angle - spread + sway * (level + 1) * 0.3, length * 0.7071, level + 1);
      branch(a, b, angle + spread + sway * (level + 1) * 0.3, length * 0.7071, level + 1);
    };
    branch(0, 0.94, 0, 0.6, 0);
    const { ctx } = pen;
    paths.forEach((path, i) => {
      const color = wheel([HUE.lilac, HUE.cyan, HUE.butter, HUE.butter], (i / levels) * 0.68);
      ctx.strokeStyle = tint(color, 0.1);
      ctx.lineWidth = lerp(12, 2, i / levels) * pen.px;
      ctx.stroke(path);
      ctx.strokeStyle = tint(color, lerp(0.9, 0.55, i / levels));
      ctx.lineWidth = lerp(2.6, 0.7, i / levels) * pen.px;
      ctx.stroke(path);
    });
    ctx.fillStyle = tint(HUE.butter, 0.42);
    ctx.fill(tips);
  },
};

/* ---- Mandelbrot zoom ---- */
/** Zooming draws ready-made pictures, each twice as close as the last. They're worked out a few rows at a time. */
const SIZE = 440;
const DEPTH = 13;
const TARGET: m.V2 = [-0.743643887, 0.131825904];
interface Plate { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; row: number }
const plates: Plate[] = [];

const ramp = once(() => Array.from({ length: 512 }, (_, i) => {
  const hex = wheel([HUE.lilac, HUE.cyan, HUE.star, HUE.butter, HUE.peach], i / 512);
  return [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16));
}));

/** Works on one picture for up to `ms` milliseconds. */
function develop(level: number, ms: number): Plate {
  let plate = plates[level];
  if (!plate) {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = SIZE;
    plate = plates[level] = { canvas, ctx: canvas.getContext("2d")!, row: 0 };
  }
  const end = performance.now() + ms;
  const step = 3.1 / 2 ** level / SIZE;
  const limit = 90 + level * 45;
  while (plate.row < SIZE && performance.now() < end) {
    const image = plate.ctx.createImageData(SIZE, 1);
    for (let i = 0; i < SIZE; i++) {
      const n = m.escape(TARGET[0] + (i - SIZE / 2) * step, TARGET[1] + (plate.row - SIZE / 2) * step, limit);
      if (n < 0) continue;
      const [r, g, b] = ramp()[Math.floor((Math.sqrt(n) * 62) % 512)]!;
      image.data.set([r!, g!, b!, 255 * clamp((n - 3) / 60, 0.02, 0.85)], i * 4);
    }
    plate.ctx.putImageData(image, 0, plate.row++);
  }
  return plate;
}

const mandelbrot: Scene = {
  id: "mandelbrot",
  name: "Mandelbrot set",
  wiki: "Mandelbrot_set",
  still: 26,
  draw(pen, t) {
    const zoom = (0.5 - 0.5 * cos(loop(t, 90) * TAU)) * (DEPTH - 1.001);
    const level = Math.floor(zoom);
    const { ctx } = pen;
    ctx.save();
    ctx.rotate(zoom * 0.22);
    // Each picture sits in the middle of the one before it. The closest ones are drawn last, on top.
    let budget = 7;
    for (const k of [level, level + 1, level - 1]) {
      if (k < 0 || k >= DEPTH) continue;
      const before = performance.now();
      develop(k, budget);
      budget = Math.max(0, budget - (performance.now() - before));
    }
    for (const k of [level - 1, level, level + 1]) {
      const plate = plates[k];
      if (!plate || (k !== level && plate.row < SIZE)) continue;
      // The one before is only needed while this one isn't ready.
      if (k === level - 1 && plates[level]!.row === SIZE) continue;
      const half = 2 ** (zoom - k);
      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, Math.min(half, 1.2), 0, 7);
      ctx.clip();
      if (k > level) {
        ctx.globalCompositeOperation = "destination-out";
        ctx.fillStyle = "#000";
        ctx.fillRect(-half, -half, half * 2, half * 2);
        ctx.globalCompositeOperation = "source-over";
      }
      ctx.drawImage(plate.canvas, -half, -half, half * 2, half * 2);
      ctx.restore();
    }
    ctx.restore();
    vignette(ctx, 0.45, 1);
  },
};

/* ---- Pendulum wave ---- */
const pendulum: Scene = {
  id: "pendulum",
  name: "Pendulum wave",
  wiki: "Pendulum_wave",
  still: 6,
  draw(pen, t) {
    const see = camera(0.95 + 0.4 * sin(t * 0.05), 0.24 + 0.14 * sin(t * 0.037), 0.92);
    const along = (i: number) => lerp(-1, 1, i / (m.PENDULUMS - 1));
    const bobs = Array.from({ length: m.PENDULUMS }, (_, i) => {
      const [angle, length] = [m.pendulumAngle(i, t), 1.55 * m.pendulumLength(i)];
      return see([along(i), sin(angle) * length, 0.82 - cos(angle) * length]);
    });
    const color = (i: number) => wheel([HUE.peach, HUE.butter, HUE.cyan, HUE.lilac], (i / m.PENDULUMS) * 0.75);
    bobs.forEach((p, i) => pen.line([see([along(i), 0, 0.82]), p], HUE.star, { width: 0.7, alpha: 0.2 * haze(p.depth) }));
    pen.line([see([-1.06, 0, 0.82]), see([1.06, 0, 0.82])], HUE.star, { width: 2, alpha: 0.75, glow: 1 });
    pen.line(bobs, HUE.lilac, { width: 1, alpha: 0.35 });
    bobs.map((p, i) => ({ p, i })).sort((a, b) => a.p.depth - b.p.depth).forEach(({ p, i }) => pen.light(p, color(i), 3.4 * p.scale, haze(p.depth, 0.45), 2.6));
  },
};

/* ---- Light in a round mirror ---- */
const caustic: Scene = {
  id: "caustic",
  name: "Caustics",
  wiki: "Caustic_(optics)",
  still: 0,
  draw(pen, t) {
    const near = 0.5 + 0.5 * cos(loop(t, 28) * TAU);
    const { ctx } = pen;
    ctx.save();
    ctx.scale(0.94, 0.94);
    ctx.rotate(-PI / 2 + t * 0.05);
    ctx.globalCompositeOperation = "lighter";
    const rays = 190;
    for (let i = 0; i < rays; i++) {
      const angle = ((i + 0.5) / rays) * TAU;
      const [p, q] = m.circleRay(angle, near);
      pen.line([{ x: p[0], y: p[1] }, { x: q[0], y: q[1] }], wheel([HUE.cyan, HUE.lilac, HUE.peach, HUE.lilac], angle / TAU), { width: 0.9, alpha: 0.24 });
    }
    pen.line(span(160, (u) => ({ x: cos(u * TAU), y: sin(u * TAU), depth: 0, scale: 1 })), HUE.star, { width: 1.6, alpha: 0.7, glow: 1 });
    if (near > 0.72) pen.light({ x: -1 / near, y: 0 }, HUE.butter, 5, ease(near, 0.72, 0.9));
    ctx.restore();
  },
};

/* ---- Light in a parabola ---- */
const parabola: Scene = {
  id: "parabola",
  name: "Parabolic mirror",
  wiki: "Parabolic_reflector",
  still: 0,
  draw(pen, t) {
    const tilt = 0.42 * sin(loop(t, 24) * TAU) ** 3;
    const { ctx } = pen;
    ctx.save();
    ctx.translate(0, 0.62);
    ctx.scale(1, -1);
    ctx.globalCompositeOperation = "lighter";
    const rays = 84;
    const point = ([x, y]: m.V2, [dx, dy]: m.V2, by: number) => ({ x: x + dx * by, y: y + dy * by });
    for (let i = 0; i <= rays; i++) {
      const x = lerp(-0.98, 0.98, i / rays);
      const at = m.mirrorAt(x);
      const color = wheel([HUE.lilac, HUE.cyan, HUE.lilac], i / rays / 1.5);
      pen.line([point(at, [-sin(tilt), cos(tilt)], 1.75 - at[1]), point(at, [0, 0], 0)], HUE.butter, { width: 0.8, alpha: 0.13 });
      pen.line([point(at, [0, 0], 0), point(at, m.mirrorRay(x, tilt), 1.25)], color, { width: 0.9, alpha: 0.34 });
    }
    pen.line(span(80, (u) => ({ x: lerp(-1, 1, u), y: m.mirrorAt(lerp(-1, 1, u))[1], depth: 0, scale: 1 })), HUE.star, { width: 2, alpha: 0.85, glow: 1 });
    pen.light({ x: 0, y: m.FOCUS }, HUE.butter, 5, lerp(0.3, 1, 1 - ease(abs(tilt), 0, 0.12)));
    ctx.restore();
    vignette(ctx, 0.62, 1.12);
  },
};

/* ---- Hopf fibration ---- */
/** A point's color comes from where it is, so that a circle can be matched to its point. */
const hopfHue = ([x, y, z]: V3) => {
  const around = wheel([HUE.cyan, HUE.lilac, HUE.peach, HUE.butter, HUE.mint], Math.atan2(y, x) / TAU);
  return wheel([around, z > 0 ? HUE.butter : HUE.cyan], 0.5 * 0.85 * z ** 4);
};
const hopf: Scene = {
  id: "hopf",
  name: "Hopf fibration",
  wiki: "Hopf_fibration",
  still: 36,
  draw(pen, t) {
    const points = dance(t);
    const see = camera(t * 0.05, 0.42, 0.34);
    const hues = points.map(hopfHue);
    const { ctx } = pen;
    const [steps, piece] = [84, 7];
    const pieces: { part: Dot[]; depth: number; hue: string; alpha: number }[] = [];
    points.forEach((base, i) => {
      const circle = span(steps, (u) => see(m.hopf(base, u * TAU)));
      for (let k = 0; k < steps; k += piece) {
        const part = circle.slice(k, k + piece + 1);
        const middle = part[piece >> 1]!;
        // Circles near the south pole are enormous, so they fade out at the picture's edge.
        const alpha = 1 - ease(Math.hypot(middle.x, middle.y), 0.72, 1.12);
        if (alpha > 0.01 && middle.depth < 3.5) pieces.push({ part, depth: middle.depth, hue: hues[i]!, alpha });
      }
    });
    pieces.sort((a, b) => a.depth - b.depth);
    for (const { part, depth, hue, alpha } of pieces) {
      // A dark edge makes the nearer circles pass over the farther ones.
      pen.line(part, HUE.night, { width: 3.4, alpha: 0.42 * alpha });
      pen.line(part, hue, { width: 1.5, alpha: alpha * haze(depth * 1.5, 0.34) });
    }
    // The sphere itself, in the corner. Each point is the color of its circle.
    const [x, y, r] = [-0.88, -0.68, 0.18];
    const small = camera(t * 0.05, 0.42, r);
    const ball = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, 0, x, y, r);
    ball.addColorStop(0, "#4a437a");
    ball.addColorStop(1, "#28224a");
    ctx.fillStyle = ball;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, 7);
    ctx.fill();
    points.forEach((p, i) => {
      const q = small(p);
      pen.dot({ x: q.x + x, y: q.y + y }, hues[i]!, q.depth > 0 ? 2.1 : 1.3, q.depth > 0 ? 1 : 0.4);
    });
  },
};

/* ---- Lorenz attractor ---- */
const LORENZ_SECONDS = 46;
const weather = once(() => {
  const steps = LORENZ_SECONDS / m.LORENZ_STEP;
  const scale = ([x, y, z]: V3): V3 => [x / 27, y / 27, (z - 25) / 27];
  const start = m.lorenz([1, 1, 20], 1200).at(-1)!;
  return [start, [start[0] + 1e-4, start[1], start[2]] as V3].map((s) => m.lorenz(s, steps).map(scale)) as [V3[], V3[]];
});
const lorenz: Scene = {
  id: "lorenz",
  name: "Lorenz attractor",
  wiki: "Lorenz_system",
  still: 21,
  draw(pen, t) {
    const [one, two] = weather();
    const see = camera(0.35 + t * 0.06, 0.12, 0.98);
    const u = loop(t, LORENZ_SECONDS);
    const fade = ease(u, 0, 0.03) * (1 - ease(u, 0.96, 1));
    const { ctx } = pen;
    ctx.globalCompositeOperation = "lighter";
    const ghost: Dot[] = [];
    for (let i = 0; i < one.length; i += 2) ghost.push(see(one[i]!));
    pen.line(ghost, HUE.lilac, { width: 0.8, alpha: 0.24 });
    // Two starts, a ten-thousandth apart. They fly together, and then they don't.
    const now = Math.floor(u * (one.length - 1));
    for (const [path, color] of [[two, HUE.peach], [one, HUE.cyan]] as const) {
      for (let k = 0; k < 9; k++) {
        const part = [];
        for (let i = now - (k + 1) * 60; i <= now - k * 60; i += 2) if (i >= 0) part.push(see(path[i]!));
        if (part.length > 1) pen.line(part, color, { width: lerp(2.4, 0.8, k / 9), alpha: fade * (1 - k / 9), glow: 1 });
      }
      pen.light(see(path[now]!), color, 4.5, fade);
    }
  },
};

export const SCENES: Scene[] = [
  hopf,
  belt,
  fourD("tesseract", "Tesseract", "Tesseract", m.tesseract, 1.75, 1.45, [HUE.lilac, HUE.cyan, HUE.star]),
  fourD("cell24", "24-cell", "24-cell", m.cell24, 1.8, 1.12, [HUE.lilac, HUE.peach, HUE.butter]),
  mobius,
  klein,
  tree,
  mandelbrot,
  pendulum,
  caustic,
  parabola,
  lorenz,
];
