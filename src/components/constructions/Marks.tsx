import type { XY } from "../../core/constructions";
import { toPixels, type Lens } from "./lens";

/** Lengths known to match, each with the same small tick across its middle. */
export function SameLength({ lens, pairs }: { lens: Lens; pairs: readonly (readonly [XY, XY])[] }) {
  return pairs.map(([a, b], i) => {
    const [[x1, y1], [x2, y2]] = [toPixels(lens, a), toPixels(lens, b)];
    const [x, y, long] = [(x1 + x2) / 2, (y1 + y2) / 2, Math.sqrt((x2 - x1) ** 2 + (y2 - y1) ** 2) || 1];
    const [u, v] = [((y1 - y2) / long) * 9, ((x2 - x1) / long) * 9];
    return (
      <g key={i} className="ruler-same">
        <line x1={x1} y1={y1} x2={x2} y2={y2} />
        <line x1={x - u} y1={y - v} x2={x + u} y2={y + v} />
      </g>
    );
  });
}

/** The small square that marks a square corner at a place, with one side towards another place. */
export function SquareCorner({ lens, at, towards }: { lens: Lens; at: XY; towards: XY }) {
  const [[x, y], [tx, ty]] = [toPixels(lens, at), toPixels(lens, towards)];
  const long = Math.sqrt((tx - x) ** 2 + (ty - y) ** 2) || 1;
  const [u, v] = [((tx - x) / long) * 15, ((ty - y) / long) * 15];
  return <path className="ruler-square" d={`M${x + u} ${y + v} l${v} ${-u} l${-u} ${-v}`} />;
}
