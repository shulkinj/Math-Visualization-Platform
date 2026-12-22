import { Line, Point, Polygon } from "mafs";
import { transform, type Op, type Ray } from "../../core/numberline";
import { C } from "../../theme/colors";

export interface RayLayerProps {
  /** The ray before the operation. */
  ray: Ray;
  op?: Op;
  /** The multiplier (or shift) shown right now; see useAnimatedK. */
  shownK?: number;
  /** Half the width of the line on screen. */
  span: number;
  color?: string;
  /** Height above the line, so two rays can be compared. */
  y?: number;
}

/** How far the far end of the ray is before the operation. Finite, so it can be seen swinging through 0. */
const REACH = 60;

/** A shaded ray that moves with the line: under a negative multiplier it shrinks to 0 and comes out the other side. */
export function RayLayer({ ray, op = "multiply", shownK = 1, span, color = C.TEAL, y = 0 }: RayLayerProps) {
  const far = ray.dir === "lt" ? -REACH : REACH;
  const end = transform(op, shownK, ray.end) ?? ray.end;
  const tail = transform(op, shownK, far) ?? far;
  const edge = span - 0.3;
  const clamp = (v: number) => Math.min(edge, Math.max(-edge, v));
  const [from, to] = [clamp(end), clamp(tail)];
  const side = Math.sign(tail - end);
  const reachesEdge = Math.abs(tail) >= edge;
  return (
    <g data-ray={side < 0 ? "left" : side > 0 ? "right" : "none"}>
      <Line.Segment point1={[from, y]} point2={[to, y]} color={color} weight={11} opacity={0.55} />
      {reachesEdge && Math.abs(to - from) > 0.5 && (
        <Polygon
          points={[
            [to - side * 0.55, y + 0.5],
            [to + side * 0.15, y],
            [to - side * 0.55, y - 0.5],
          ]}
          color={color}
          fillOpacity={0.9}
          weight={1}
        />
      )}
      {Math.abs(end) <= edge && (
        <>
          <Point x={end} y={y} color={color} />
          {/* An open end is a ring: the end itself isn't included. */}
          {!ray.closed && <Point x={end} y={y} color={C.BG} svgCircleProps={{ r: 3.5 }} />}
        </>
      )}
    </g>
  );
}
