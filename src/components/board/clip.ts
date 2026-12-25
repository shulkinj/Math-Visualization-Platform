import type { Direction, LatticePoint } from "../../core/math";

/** Where the line through `base` enters and leaves the square -size..size, as two ends measured out from the base. */
export function clipLine(
  [x, y]: LatticePoint,
  { rise, run }: Direction,
  size = 10,
): [start: [number, number], end: [number, number]] {
  let back = -Infinity;
  let ahead = Infinity;
  for (const [p, d] of [
    [x, run],
    [y, rise],
  ]) {
    if (d === 0) continue;
    const a = (-size - p) / d;
    const b = (size - p) / d;
    back = Math.max(back, Math.min(a, b));
    ahead = Math.min(ahead, Math.max(a, b));
  }
  if (!Number.isFinite(back))
    return [
      [x, y],
      [x, y],
    ];
  return [
    [x + back * run, y + back * rise],
    [x + ahead * run, y + ahead * rise],
  ];
}
