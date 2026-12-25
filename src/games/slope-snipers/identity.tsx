import { C, MANIM } from "../../theme/colors";

/** Each player is a color AND a shape, so nobody has to tell colors apart. Shapes fit in a circle of radius 1. */
const LOOKS: { color: string; shape: string; path: string }[] = [
  { color: C.BLUE, shape: "circle", path: "M-0.9 0a0.9 0.9 0 1 0 1.8 0a0.9 0.9 0 1 0 -1.8 0z" },
  { color: C.ORANGE, shape: "square", path: "M-0.8 -0.8h1.6v1.6h-1.6z" },
  { color: C.GREEN, shape: "triangle", path: "M0 -1L0.95 0.75H-0.95z" },
  { color: MANIM.MAROON_B, shape: "diamond", path: "M0 -1.1L1.1 0L0 1.1L-1.1 0z" },
  { color: MANIM.PURPLE_A, shape: "cross", path: "M-0.35 -1h0.7v0.65h0.65v0.7h-0.65v0.65h-0.7v-0.65h-0.65v-0.7h0.65z" },
  { color: C.WHITE, shape: "flag", path: "M-1 -0.8H1L0.4 0L1 0.8H-1z" },
  // Only the fleet ruleset has boards of more than six.
  { color: MANIM.TEAL_B, shape: "hexagon", path: "M-0.5 -0.9H0.5L1.02 0L0.5 0.9H-0.5L-1.02 0z" },
  { color: MANIM.PINK, shape: "hourglass", path: "M-0.9 -0.95H0.9L0.28 0L0.9 0.95H-0.9L-0.28 0z" },
];

export const lookOf = (slot: number | null) => LOOKS[slot ?? 0] ?? LOOKS[0];

/** A player's shape at a pixel position, for inside an SVG. */
export function Marker({ slot, x = 0, y = 0, r }: { slot: number | null; x?: number; y?: number; r: number }) {
  const { color, path } = lookOf(slot);
  return (
    <g transform={`translate(${x} ${y}) scale(${r})`}>
      <path className="ss-marker" d={path} fill={color} stroke="#000" strokeWidth={0.22} />
    </g>
  );
}

/** A player's shape on its own, for lists. */
export function Badge({ slot }: { slot: number | null }) {
  return (
    <svg className="ss-badge" viewBox="-1.25 -1.25 2.5 2.5" role="img" aria-label={lookOf(slot).shape}>
      <Marker slot={slot} r={1} />
    </svg>
  );
}
