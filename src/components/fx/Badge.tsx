import { colorOf, shapeOf } from "./groups";

/** A player's shape in their group's color. */
export function Badge({ seat, group }: { seat: number; group: number }) {
  const { path, shape } = shapeOf(seat);
  return (
    <svg className="fx-avatar" viewBox="-1.25 -1.25 2.5 2.5" role="img" aria-label={shape}>
      <path d={path} fill={colorOf(group)} stroke="var(--bg)" strokeWidth={0.14} />
    </svg>
  );
}
