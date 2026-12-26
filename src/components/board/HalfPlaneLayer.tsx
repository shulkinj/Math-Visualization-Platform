import { useMemo } from "react";
import type { HalfPlane, LatticePoint } from "../../core/math";
import { C } from "../../theme/colors";
import { boundaryIn, boundaryPoints, boxShape, clipToAll, discShape, type XY } from "./halfPlaneShape";
import { useBoardPixels } from "./useBoardPixels";
import { usePlaneMorph } from "./usePlaneMorph";

export interface HalfPlaneLayerProps {
  /** One half-plane, or several to shade only where they overlap (a feasible region, a band, a wedge). */
  planes: readonly HalfPlane[];
  /** Shading and boundary color. Default blue. */
  color?: string;
  /** How strong the shading is, 0 to 1. Default 0.22. Use 0 for the boundary alone. */
  shade?: number;
  /** Shade and draw only inside this circle. Leave it out to fill the board. */
  circle?: { center: LatticePoint; radius: number };
  /** The board shows -half..half. Shading and boundaries stop half a square past that. Default 10. */
  half?: number;
  /**
   * Mark the whole-number points on the boundary: filled if the inequality includes them (solid), hollow if it doesn't
   * (dashed). Default true.
   */
  points?: boolean;
  /** Line width in pixels. Default 3. */
  width?: number;
  /** Jump to a new inequality instead of springing to it. The device's reduced-motion setting does this too. */
  still?: boolean;
}

/**
 * Shades an inequality on a Board (or CameraBoard), with its boundary solid (≤, ≥) or dashed (<, >). When `planes`
 * changes, the line and shading spring to the new place, so students see how each number moves it. Which points count
 * as included comes from the exact tests in core/math, never from the drawing.
 *
 *     <Board size={8}>
 *       <HalfPlaneLayer half={8} planes={[{ stake: [0, 1], dir: { rise: 2, run: 1 }, side: 1, boundary: "dashed" }]} />
 *     </Board>
 *
 * `planes` with two or more entries shades the intersection, which is what a feasible region needs.
 */
export function HalfPlaneLayer({
  planes,
  color = C.BLUE,
  shade = 0.22,
  circle,
  half = 10,
  points = true,
  width = 3,
  still = false,
}: HalfPlaneLayerProps) {
  const { at, unit } = useBoardPixels();
  const drawn = usePlaneMorph(planes, still);
  const cx = circle?.center[0] ?? 0;
  const cy = circle?.center[1] ?? 0;
  const radius = circle?.radius;
  const room = useMemo(() => {
    const box = boxShape(half + 0.5);
    if (radius === undefined) return box;
    // A circle near the edge is cut off by the map.
    const inside = (p: XY): XY => [clamp(p[0], half + 0.5), clamp(p[1], half + 0.5)];
    return discShape([cx, cy], radius).map(inside);
  }, [half, cx, cy, radius]);
  const region = clipToAll(room, drawn);
  const marks = useMemo(
    () => (points ? boundaryPoints(planes, half, radius === undefined ? undefined : { center: [cx, cy], radius }) : []),
    [points, planes, half, cx, cy, radius],
  );
  const px = ([x, y]: XY) =>
    at(x, y)
      .map((n) => n.toFixed(1))
      .join(" ");
  return (
    <g style={{ pointerEvents: "none" }}>
      {region.length > 2 && shade > 0 && (
        <path d={`M${region.map(px).join("L")}Z`} style={{ fill: color, fillOpacity: shade, stroke: "none" }} />
      )}
      {drawn.map((h, i) => {
        // Only the part of each line that borders the region, brighter than the part that doesn't.
        const whole = boundaryIn(room, h);
        const others = drawn.filter((_, j) => j !== i);
        const cut = others.length ? boundaryIn(clipToAll(room, others), h) : whole;
        const dash = planes[i].boundary === "dashed" ? `${width * 3} ${width * 2.4}` : undefined;
        // As styles, because Mafs has its own CSS for every path.
        const pen = { stroke: color, strokeWidth: width, strokeDasharray: dash, fill: "none" };
        return (
          <g key={i}>
            {whole && cut !== whole && (
              <path d={`M${px(whole[0])}L${px(whole[1])}`} style={{ ...pen, strokeOpacity: 0.3 }} />
            )}
            {cut && <path d={`M${px(cut[0])}L${px(cut[1])}`} style={pen} />}
          </g>
        );
      })}
      {marks.map(({ at: p, included }) => {
        const [x, y] = at(p[0], p[1]);
        const r = Math.max(3, Math.min(7, unit * 0.17));
        return (
          <circle
            key={p.join()}
            cx={x}
            cy={y}
            r={r}
            fill={included ? color : C.BG}
            stroke={included ? C.BG : color}
            strokeWidth={included ? 1 : 2}
          />
        );
      })}
    </g>
  );
}

const clamp = (n: number, most: number) => Math.max(-most, Math.min(most, n));
