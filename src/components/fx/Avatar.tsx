import { lookOfSeat } from "./looks";

/** A player's shape and color, by seat number. Pair it with their name. */
export function Avatar({ seat, className = "" }: { seat: number; className?: string }) {
  const { color, shape, path } = lookOfSeat(seat);
  return (
    <svg className={`fx-avatar ${className}`} viewBox="-1.25 -1.25 2.5 2.5" role="img" aria-label={shape}>
      <path d={path} fill={color} stroke="var(--bg)" strokeWidth={0.14} />
    </svg>
  );
}
