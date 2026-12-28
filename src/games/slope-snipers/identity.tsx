import { LOOKS } from "../../components/fx";

/** Up to eight on a board. The looks are shared with other games. */
export const lookOf = (slot: number | null) => LOOKS[slot ?? 0] ?? LOOKS[0];

/** A player's shape at a pixel position, for inside an SVG. */
export function Marker({ slot, x = 0, y = 0, r }: { slot: number | null; x?: number; y?: number; r: number }) {
  const { color, path } = lookOf(slot);
  return (
    <g transform={`translate(${x} ${y}) scale(${r})`}>
      <path className="ss-marker" d={path} fill={color} stroke="var(--bg)" strokeWidth={0.22} />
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
