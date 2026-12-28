/**
 * The geometry behind the sky's animations, with no drawing. Each is an exact function of its inputs, so a scene can
 * run forwards, backwards or along with the scroll bar. math.test.ts checks the claims made here.
 */
export type V3 = [number, number, number];
export type V4 = [number, number, number, number];
export const TAU = Math.PI * 2;

export const clamp = (x: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
/** 0 before `from`, 1 after `to`, and a gentle ease between. */
export const ease = (x: number, from = 0, to = 1) => {
  const u = clamp((x - from) / (to - from));
  return u * u * u * (u * (6 * u - 15) + 10);
};
export const lerp = (a: number, b: number, u: number) => a + (b - a) * u;
export const lerp3 = (a: V3, b: V3, u: number): V3 => [lerp(a[0], b[0], u), lerp(a[1], b[1], u), lerp(a[2], b[2], u)];
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/* ---- Dirac belt trick ---- */

/** Turns `v` about the unit `axis`. */
export function turn(v: V3, axis: V3, angle: number): V3 {
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  const k = cross(axis, v);
  const d = dot(axis, v) * (1 - c);
  return [v[0] * c + k[0] * s + axis[0] * d, v[1] * c + k[1] * s + axis[1] * d, v[2] * c + k[2] * s + axis[2] * d];
}

/**
 * How space has turned at depth `s` (0 at the ball, 1 at the fixed frame) when the ball has turned by `angle`:
 * half the angle about z, then half about an axis that tips over from z to −z. At the ball the halves add up, and at
 * the frame they cancel. After 720° everything is back where it began, but after 360° the belts are not.
 */
export function beltTurn(v: V3, s: number, angle: number): V3 {
  const tip = Math.PI * s;
  return turn(turn(v, [Math.sin(tip), 0, Math.cos(tip)], angle / 2), [0, 0, 1], angle / 2);
}

/* ---- 4D polytopes ---- */

export interface Polytope { points: V4[]; edges: [number, number][] }

/** Joins the pairs of points that are closest together. */
function polytope(points: V4[]): Polytope {
  const gap = (a: V4, b: V4) => a.reduce((sum, x, i) => sum + (x - b[i]!) ** 2, 0);
  const least = Math.min(...points.slice(1).map((p) => gap(points[0]!, p)));
  const edges: [number, number][] = [];
  points.forEach((p, i) => points.forEach((q, j) => i < j && Math.abs(gap(p, q) - least) < 1e-9 && edges.push([i, j])));
  return { points, edges };
}

export const tesseract = () =>
  polytope(Array.from({ length: 16 }, (_, n) => [1, 2, 4, 8].map((bit) => (n & bit ? 0.5 : -0.5)) as V4));

/** The 24-cell's corners: every way to put ±1 in two places and 0 in the others. */
export function cell24(): Polytope {
  const points: V4[] = [];
  for (let i = 0; i < 4; i++)
    for (let j = i + 1; j < 4; j++)
      for (const a of [1, -1]) for (const b of [1, -1]) {
        const p: V4 = [0, 0, 0, 0];
        p[i] = a * Math.SQRT1_2;
        p[j] = b * Math.SQRT1_2;
        points.push(p);
      }
  return polytope(points);
}

/** Turns in two planes at once, xw and yz, which only four dimensions have room for. */
export function turn4([x, y, z, w]: V4, a: number, b: number): V4 {
  const [ca, sa, cb, sb] = [Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b)];
  return [x * ca - w * sa, y * cb - z * sb, y * sb + z * cb, x * sa + w * ca];
}

/* ---- Möbius strip ---- */

/**
 * A strip of paper on its way to being a Möbius strip. `along` is from 0 to 2π, `across` is the distance from the
 * middle, and `bend` goes from 0 (flat) to 1 (the ends meet, after a half twist).
 */
export function paperStrip(along: number, across: number, bend: number): V3 {
  const a = along - Math.PI;
  const tilt = Math.PI / 2 + (bend * a) / 2;
  const k = Math.max(bend, 1e-4);
  const out = 1 / k + across * Math.cos(tilt);
  // The middle of the strip stays put, at (−1, 0, 0), as the ends come round to meet.
  return [1 / k - 1 - out * Math.cos(a * k), -out * Math.sin(a * k), across * Math.sin(tilt)];
}

/**
 * The same Möbius strip as part of a surface in 4D, seen by stereographic projection. `h` goes round from 0 to 2π,
 * which is twice round the strip, and `sigma` is the distance from the middle, so 0 is the center line.
 * Cut out the center line and the rest is one band. Raising `sigma` slides that band along the surface until it opens
 * into one big loop, and since the surface never meets itself, the band never passes through itself. `tip` moves the
 * projection's center along to match.
 */
export function mobius(h: number, sigma: number, tip: number): V3 {
  const [a, b] = [Math.cos(sigma), Math.sin(sigma)];
  const [x, y, z, w] = [a * Math.cos(2 * h), a * Math.sin(2 * h), b * Math.sin(h), b * Math.cos(h)];
  const [c, s] = [Math.cos(tip), Math.sin(tip)];
  const k = 1 / (1 - (c * w - s * x));
  return [(c * x + s * w) * k, y * k, z * k];
}

/* ---- Klein bottle ---- */

/** The figure-8 Klein bottle. The halves |v| < π/2 and |v − π| < π/2 are both Möbius strips, and mirror images. */
export function klein(u: number, v: number, ring = 1): V3 {
  const [c, s] = [Math.cos(u / 2), Math.sin(u / 2)];
  const [p, q] = [0.52 * Math.sin(v), 0.4 * Math.sin(2 * v)];
  const out = ring + c * p - s * q;
  return [out * Math.cos(u), out * Math.sin(u), s * p + c * q];
}

/* ---- Pendulum wave ---- */

export const PENDULUMS = 44;
/** Seconds until every pendulum is back in step. */
export const PENDULUM_LOOP = 80;
const swings = (i: number) => 36 + i;
/** Each makes one more swing per loop than its neighbor, so by T = 2π√(L/g) its string must be this long. */
export const pendulumLength = (i: number) => (swings(0) / swings(i)) ** 2;
export const pendulumAngle = (i: number, t: number) => 0.42 * Math.cos((TAU * swings(i) * t) / PENDULUM_LOOP);

/* ---- Light in mirrors ---- */

export type V2 = [number, number];

export function reflect([x, y]: V2, [nx, ny]: V2): V2 {
  const d = 2 * (x * nx + y * ny);
  return [x - d * nx, y - d * ny];
}

/**
 * Light from a lamp at (−1/near, 0) meets a round mirror at `angle`, and crosses to the second point returned.
 * near = 1 puts the lamp on the mirror, and the light outlines a cardioid. near = 0 is a lamp infinitely far away,
 * and the outline is a nephroid.
 */
export function circleRay(angle: number, near: number): [V2, V2] {
  const at: V2 = [Math.cos(angle), Math.sin(angle)];
  const inward: V2 = [near * at[0] + 1, near * at[1]];
  const size = Math.hypot(...inward) || 1;
  const out = reflect([inward[0] / size, inward[1] / size], at);
  const length = -2 * (out[0] * at[0] + out[1] * at[1]);
  return [at, [at[0] + length * out[0], at[1] + length * out[1]]];
}

/** The mirror y = x²/4f, which sends straight-down light through (0, f). */
export const FOCUS = 0.42;
export const mirrorAt = (x: number): V2 => [x, (x * x) / (4 * FOCUS)];
/** Where light tilted by `tilt` goes after meeting the mirror at x. */
export function mirrorRay(x: number, tilt: number): V2 {
  const slope = x / (2 * FOCUS);
  const size = Math.hypot(slope, 1);
  return reflect([Math.sin(tilt), -Math.cos(tilt)], [-slope / size, 1 / size]);
}

/* ---- Hopf fibration ---- */

/** One point on the circle that lies over `base`, a point of the ordinary sphere. `psi` goes round that circle. */
export function hopf(base: V3, psi: number): V3 {
  const half = Math.acos(clamp(base[2], -1, 1)) / 2;
  const around = Math.atan2(base[1], base[0]);
  const [a, b] = [Math.cos(half), Math.sin(half)];
  const k = 1 / (1 - b * Math.sin(psi));
  return [a * Math.cos(psi + around) * k, a * Math.sin(psi + around) * k, b * Math.cos(psi) * k];
}

/* ---- Lorenz attractor ---- */

export const LORENZ_STEP = 0.005;
/** Follows Lorenz's equations (σ = 10, ρ = 28, β = 8/3) from `start` by the Runge–Kutta method. */
export function lorenz(start: V3, steps: number): V3[] {
  const f = ([x, y, z]: V3): V3 => [10 * (y - x), x * (28 - z) - y, x * y - (8 / 3) * z];
  const add = (p: V3, d: V3, h: number): V3 => [p[0] + d[0] * h, p[1] + d[1] * h, p[2] + d[2] * h];
  const h = LORENZ_STEP;
  const path = [start];
  for (let i = 1, p = start; i < steps; i++) {
    const a = f(p);
    const b = f(add(p, a, h / 2));
    const c = f(add(p, b, h / 2));
    const d = f(add(p, c, h));
    path.push((p = [0, 1, 2].map((k) => p[k]! + (h / 6) * (a[k]! + 2 * b[k]! + 2 * c[k]! + d[k]!)) as V3));
  }
  return path;
}

/* ---- Mandelbrot set ---- */

/** How fast c = (x, y) escapes under z → z² + c, smoothed, or −1 if it hasn't after `limit` steps. */
export function escape(x: number, y: number, limit: number): number {
  const q = (x - 0.25) ** 2 + y * y;
  if (q * (q + x - 0.25) < y * y * 0.25 || (x + 1) ** 2 + y * y < 0.0625) return -1;
  let [a, b, aa, bb] = [0, 0, 0, 0];
  for (let n = 0; n < limit; n++) {
    b = 2 * a * b + y;
    a = aa - bb + x;
    aa = a * a;
    bb = b * b;
    if (aa + bb > 64) return Math.max(0, n + 2 - Math.log2(Math.log2(aa + bb)));
  }
  return -1;
}
