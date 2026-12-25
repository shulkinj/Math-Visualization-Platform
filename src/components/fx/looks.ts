import { C, MANIM } from "../../theme/colors";

/** Each player is a color AND a shape, so nobody has to tell colors apart. Shapes fit in a circle of radius 1. */
export const LOOKS: { color: string; shape: string; path: string }[] = [
  { color: C.BLUE, shape: "circle", path: "M-0.9 0a0.9 0.9 0 1 0 1.8 0a0.9 0.9 0 1 0 -1.8 0z" },
  { color: C.ORANGE, shape: "square", path: "M-0.8 -0.8h1.6v1.6h-1.6z" },
  { color: C.GREEN, shape: "triangle", path: "M0 -1L0.95 0.75H-0.95z" },
  { color: MANIM.MAROON_B, shape: "diamond", path: "M0 -1.1L1.1 0L0 1.1L-1.1 0z" },
  { color: MANIM.PURPLE_A, shape: "cross", path: "M-0.35 -1h0.7v0.65h0.65v0.7h-0.65v0.65h-0.7v-0.65h-0.65v-0.7h0.65z" },
  { color: C.WHITE, shape: "flag", path: "M-1 -0.8H1L0.4 0L1 0.8H-1z" },
  { color: MANIM.TEAL_B, shape: "hexagon", path: "M-0.5 -0.9H0.5L1.02 0L0.5 0.9H-0.5L-1.02 0z" },
  { color: MANIM.PINK, shape: "hourglass", path: "M-0.9 -0.95H0.9L0.28 0L0.9 0.95H-0.9L-0.28 0z" },
];

/** A look for any seat number. The first 64 are all different. */
export function lookOfSeat(seat: number): { color: string; shape: string; path: string } {
  const n = LOOKS.length;
  const { shape, path } = LOOKS[seat % n];
  return { shape, path, color: LOOKS[(seat + Math.floor(seat / n)) % n].color };
}
