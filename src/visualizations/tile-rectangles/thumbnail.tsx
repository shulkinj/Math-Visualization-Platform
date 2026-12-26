import { Label } from "../../components/thumbnail";
import { defineThumbnail } from "../../core/defineVisualization";
import { during, lerp } from "../../core/easing";
import { C } from "../../theme/colors";

const X = 32; // how long x is
const U = 11; // how long 1 is
const LEFT = 42;
const TOP = 18;

interface Tile {
  /** Where it goes in the rectangle. */
  x: number;
  y: number;
  w: number;
  h: number;
  color: string;
}

// x² + 6x + 8, which isn't one of the challenge levels.
const TILES: Tile[] = [
  { x: 0, y: 0, w: X, h: X, color: C.BLUE },
  ...[0, 1, 2, 3].map((i) => ({ x: X + i * U, y: 0, w: U, h: X, color: C.GREEN })),
  ...[0, 1].map((i) => ({ x: 0, y: X + i * U, w: X, h: U, color: C.GREEN })),
  ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => ({
    x: X + (i % 4) * U,
    y: X + Math.floor(i / 4) * U,
    w: U,
    h: U,
    color: C.YELLOW,
  })),
];

/** Loose tiles come together and fill a rectangle. */
export default defineThumbnail({
  seconds: 4,
  draw: (t) => (
    <>
      {TILES.map((tile, i) => {
        const p = during(t, i * 0.05, i * 0.05 + 0.24);
        return (
          <rect
            key={i}
            x={lerp((i * 53) % 128, LEFT + tile.x, p)}
            y={lerp(4 + ((i * 31) % 50), TOP + tile.y, p)}
            width={tile.w}
            height={tile.h}
            fill={tile.color}
            fillOpacity={0.45}
            stroke={tile.color}
          />
        );
      })}
      <Label x={LEFT + X / 2 - 2} y={TOP + X / 2 + 4} size={12} opacity={during(t, 0.24, 0.34)}>
        {[{ text: "x", italic: true }, "²"]}
      </Label>
      <rect
        x={LEFT}
        y={TOP}
        width={X + 4 * U}
        height={X + 2 * U}
        fill="none"
        stroke={C.WHITE}
        strokeWidth={2}
        opacity={during(t, 0.92, 1)}
      />
    </>
  ),
});
