import { pointAt } from "./regions";

export type Point = readonly [number, number];
/** The point this far from another, at an angle in degrees, counterclockwise from the right. */
export const from = ([x, y]: Point, angle: number, far: number): Point => {
  const [dx, dy] = pointAt(angle);
  return [x + far * dx, y - far * dy];
};

export interface CornerProps {
  at: Point;
  /** Where it starts and how wide it is, in degrees. */
  start: number;
  wide: number;
  radius: number;
  color: string;
  /** Matching angles have the same number of arcs, so color isn't the only sign. */
  arcs?: 1 | 2 | 3;
  /** Its letter. The size in degrees goes with it unless `bare`. */
  name: string;
  bare?: boolean;
  /** How far from the corner the label goes. */
  labelAt: number;
  faded?: boolean;
}

/** An angle, filled and labeled. */
export function Corner({ at, start, wide, radius, color, arcs = 1, name, bare, labelAt, faded }: CornerProps) {
  const arc = (r: number) => {
    const [[x1, y1], [x2, y2]] = [from(at, start, r), from(at, start + wide, r)];
    return `${x1} ${y1}A${r} ${r} 0 0 0 ${x2} ${y2}`;
  };
  const [x, y] = from(at, start + wide / 2, labelAt);
  return (
    <g opacity={faded ? 0.25 : 1}>
      <path d={`M${at[0]} ${at[1]}L${arc(radius)}Z`} fill={color} fillOpacity={0.3} />
      {Array.from({ length: arcs }, (_, i) => (
        <path key={i} d={`M${arc(radius - 6 * i)}`} fill="none" stroke={color} strokeWidth={2.6} />
      ))}
      <text x={x} y={y}>
        <tspan className="letter">{name}</tspan>
        {!bare && ` = ${wide}°`}
      </text>
    </g>
  );
}
