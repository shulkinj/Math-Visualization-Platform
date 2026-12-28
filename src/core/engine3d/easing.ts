import { smooth, thereAndBack } from "../easing";

/** Eases are named, not passed as functions, so a timeline stays plain data. `smooth` is the project's usual one. */
export const EASES = {
  linear: (t: number) => t,
  smooth: (t: number) => smooth(t),
  /** Speeds up, like something falling. */
  fall: (t: number) => t * t,
  /** Slows to a stop. */
  land: (t: number) => 1 - (1 - t) * (1 - t),
  /** Goes a little too far, then comes back. */
  overshoot: (t: number) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2,
  /** Out and home again: ends where it began. */
  thereAndBack: (t: number) => thereAndBack(t),
} as const;

export type Ease = keyof typeof EASES;

/** Eased progress, exact at both ends. */
export function ease(name: Ease | undefined, t: number): number {
  if (t <= 0) return 0;
  if (t >= 1) return name === "thereAndBack" ? 0 : 1;
  return EASES[name ?? "smooth"](t);
}
