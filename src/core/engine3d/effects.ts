import { streamFor } from "../math/random";
import type { Vec3 } from "./math";

/** A puff of particles. Where each one is depends only on the seed and the time, so effects can be paused and replayed. */
export interface Burst {
  type: "burst";
  t: number;
  /** How long the longest-lived particle lasts. */
  duration: number;
  position: Vec3;
  color: string;
  count: number;
  seed: number;
  speed?: number;
  gravity?: number;
  size?: number;
}

/** Trembles the camera, dying away. `amplitude` is in cells. */
export interface Shake {
  type: "shake";
  t: number;
  duration: number;
  amplitude: number;
  seed: number;
}

export interface Particle {
  position: Vec3;
  size: number;
  /** 1 when new, 0 when gone. */
  life: number;
}

interface Spark {
  velocity: Vec3;
  life: number;
  size: number;
}

const sparks = new Map<string, readonly Spark[]>();

/** Every particle's start, for a seed. A smaller cap keeps the first few, so shedding never reshuffles the rest. */
function sparksOf(seed: number, count: number): readonly Spark[] {
  const id = `${seed}:${count}`;
  let list = sparks.get(id);
  if (list) return list;
  const rand = streamFor("burst", seed);
  list = Array.from({ length: count }, () => {
    const around = rand() * 2 * Math.PI;
    const up = 0.35 + 0.65 * rand();
    const out = Math.sqrt(1 - up * up);
    const speed = 0.5 + 0.5 * rand();
    return {
      velocity: [Math.cos(around) * out * speed, up * speed, Math.sin(around) * out * speed] as Vec3,
      life: 0.55 + 0.45 * rand(),
      size: 0.6 + 0.4 * rand(),
    };
  });
  if (sparks.size > 200) sparks.clear();
  sparks.set(id, list);
  return list;
}

/** A burst's living particles at timeline time `t`, at most `cap` of them. */
export function particlesAt(burst: Burst, t: number, cap = Infinity): Particle[] {
  const age = t - burst.t;
  if (age < 0 || age >= burst.duration) return [];
  const { position: p, speed = 4, gravity = 9, size = 0.14 } = burst;
  const out: Particle[] = [];
  const list = sparksOf(burst.seed, burst.count);
  for (let i = 0; i < Math.min(cap, list.length); i++) {
    const s = list[i];
    const life = 1 - age / (burst.duration * s.life);
    if (life <= 0) continue;
    const v = s.velocity;
    const y = p[1] + v[1] * speed * age - (gravity * age * age) / 2;
    out.push({ position: [p[0] + v[0] * speed * age, y, p[2] + v[2] * speed * age], size: size * s.size * life, life });
  }
  return out;
}

/** How far a shake has pushed the view, right and up. */
export function shakeAt(shake: Shake, t: number): [right: number, up: number] {
  const p = (t - shake.t) / shake.duration;
  if (!(p >= 0 && p < 1)) return [0, 0];
  const rand = streamFor("shake", shake.seed);
  const wave = () => {
    const [a, b] = [rand() * 6.283, rand() * 6.283];
    const age = t - shake.t;
    return 0.6 * Math.sin(a + age * 61) + 0.4 * Math.sin(b + age * 97);
  };
  const k = shake.amplitude * (1 - p) ** 2;
  return [wave() * k, wave() * k];
}
