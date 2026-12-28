import { clamp, dot, ease, lerp, TAU, turn, type V3 } from "./math";

/**
 * What the points on the sphere do in the Hopf animation. Every point carries a circle with it, so moving the points
 * is what makes the picture. They take one formation after another, and glide between them.
 */
export const POINTS = 96;
/** Seconds in each formation, including the glide into the next one. */
const HOLD = 17;
const GLIDE = 5;

/** A place on the sphere: `down` is the angle from the north pole, whose circle is the round one in the middle. */
const place = (down: number, around: number): V3 => [Math.sin(down) * Math.cos(around), Math.sin(down) * Math.sin(around), Math.cos(down)];

/** `u` is the point's place in line, from 0 to 1, and `t` is how long this formation has been going. */
type Formation = (u: number, t: number) => V3;

/** Splits the line into `n` groups. Gives the group, and the point's place in it. */
const group = (u: number, n: number): [number, number] => {
  const g = Math.min(n - 1, Math.floor(u * n));
  return [g, u * n - g];
};

export const FORMATIONS: Formation[] = [
  // A small ring round the north pole opens and closes: a torus, thin then fat.
  (u, t) => place(1.05 + 0.55 * Math.sin(t * 0.3), u * TAU + t * 0.12),
  // A ring tumbles right over the poles. As a point passes the south pole, its circle swings out into a straight line.
  (u, t) => turn(place(1.15, u * TAU), [Math.cos(t * 0.05), Math.sin(t * 0.05), 0], t * 0.5),
  // Three broken rings at different heights turn at different speeds, which opens up the nested tori.
  (u, t) => {
    const [g, v] = group(u, 3);
    return place([0.55, 1.35, 2.1][g]!, v * TAU * 0.66 + t * [0.5, -0.36, 0.28][g]! + g * 2);
  },
  // Six small loops in a flower, breathing in and out.
  (u, t) => {
    const [g, v] = group(u, 6);
    const around = (g / 6) * TAU + t * 0.14;
    const down = 1.2 + 0.35 * Math.sin(t * 0.24);
    const a = v * TAU + t * 0.5;
    const [middle, east, south] = [place(down, around), place(Math.PI / 2, around + Math.PI / 2), place(down + Math.PI / 2, around)];
    return middle.map((x, i) => x + 0.36 * (Math.cos(a) * south[i]! + Math.sin(a) * east[i]!)) as V3;
  },
  // One long spiral from the north pole most of the way to the south.
  (u, t) => place(lerp(0.12, 2.35, u), u * TAU * 2.4 + t * 0.3),
  // Two arcs from pole to pole sweep round, one each way, like doors.
  (u, t) => {
    const [g, v] = group(u, 2);
    return place(lerp(0.15, 2.75, v), (g ? -1 : 1) * t * 0.26 + g * 2.2 + 0.7 * Math.sin(v * 3 + t * 0.2));
  },
];
export const DANCE_SECONDS = HOLD * FORMATIONS.length;

const unit = (p: V3): V3 => {
  const size = Math.hypot(...p) || 1;
  return [p[0] / size, p[1] / size, p[2] / size];
};

/** Part of the way from `a` to `b` along the sphere. */
function glide(a: V3, b: V3, u: number): V3 {
  const angle = Math.acos(clamp(dot(a, b), -1, 1));
  if (angle < 1e-4) return b;
  if (angle > Math.PI - 1e-3) return glide(a, unit([b[0] + 0.01, b[1], b[2]]), u);
  const [p, q] = [Math.sin((1 - u) * angle) / Math.sin(angle), Math.sin(u * angle) / Math.sin(angle)];
  return [a[0] * p + b[0] * q, a[1] * p + b[1] * q, a[2] * p + b[2] * q];
}

/** Runs from 0 to `length`, starting and stopping gently. */
const settle = (t: number, length: number) => {
  const soft = 2.5;
  if (t < soft) return (t * t) / (2 * soft);
  if (t < length) return t - soft / 2;
  if (t < length + soft) return length - ((length + soft - t) ** 2) / (2 * soft);
  return length;
};

/**
 * Where all the points are at time `t`. Each formation comes to rest before the glide to the next, or a point could
 * change its mind about which way round the sphere is shorter. The whole sphere turns slowly all the while.
 */
export function dance(t: number): V3[] {
  const now = Math.floor(t / HOLD);
  const since = t - now * HOLD;
  const pick = (n: number) => FORMATIONS[((n % FORMATIONS.length) + FORMATIONS.length) % FORMATIONS.length]!;
  const change = ease(since, HOLD - GLIDE, HOLD);
  const clock = settle(since, HOLD - GLIDE - 1);
  return Array.from({ length: POINTS }, (_, i) => {
    const u = i / POINTS;
    const from = unit(pick(now)(u, clock));
    return turn(change === 0 ? from : glide(from, unit(pick(now + 1)(u, 0)), change), [0, 0, 1], t * 0.1);
  });
}
