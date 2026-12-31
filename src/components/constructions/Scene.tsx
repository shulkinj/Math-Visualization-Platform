import { motion, useReducedMotion } from "motion/react";
import {
  givenCount,
  inkOf,
  letterOf,
  placeAt,
  type Figure,
  type Start,
  type Step,
  type Thing,
  type XY,
} from "../../core/constructions";
import { arcPath, toPixels, type Lens } from "./lens";

interface SceneProps {
  lens: Lens;
  start: Start;
  steps: readonly Step[];
  figure: Figure;
  /** Points the compass is set to. */
  width?: readonly [number, number] | null;
  /** Set the compass from here, so it gets a marker. */
  mark?: number | null;
  /** Drawn by hand just now, so it isn't drawn again. */
  byHand?: number | null;
  /** Every point looks alike, for a construction where how a point was made is the question. */
  plain?: boolean;
  /** One thing to pick out, by number. */
  lit?: number | null;
  /** Corners to join up, for the figure being made. */
  outline?: readonly number[];
}

/** Everything made so far. How each point was made shows in its shape: a ring is exact, and a hollow dot is by eye. */
export function Scene({ lens, start, steps, figure, width, mark, byHand, plain, lit, outline }: SceneProps) {
  const still = useReducedMotion() ?? false;
  const first = givenCount(start);
  const place = (id: number) => {
    const thing = figure[id];
    return thing?.kind === "point" ? toPixels(lens, thing.at) : null;
  };
  /** The drawn parts of a circle, as paths, or null for all of it. */
  const arcsOf = (id: number): string[] | null => {
    const [ink, step, circle] = [inkOf(start, steps, figure, id), steps[id - first] as Step | undefined, figure[id]];
    if (!ink || step?.make !== "circle" || circle?.kind !== "circle") return null;
    const [a, b] = step.width.map((n) => figure[n]);
    if (a?.kind !== "point" || b?.kind !== "point") return null;
    const width: [XY, XY] = [a.at, b.at];
    return ink.map((arc) =>
      arcPath(arc, Math.sqrt(circle.r2) * lens.unit, (turn) => toPixels(lens, placeAt(circle.center, width, turn))),
    );
  };
  const corners = outline?.map(place);
  const span = width?.map(place);
  // Letters go on the far side of their point from the rest, clear of what joins them up.
  const points = figure.flatMap((thing) => (thing?.kind === "point" ? [toPixels(lens, thing.at)] : []));
  const heart = [0, 1].map((k) => points.reduce((sum, p) => sum + p[k], 0) / points.length);
  return (
    <>
      {corners?.every((c) => c !== null) && (
        <polygon className="ruler-outline" points={corners.map((c) => c.join(",")).join(" ")} />
      )}
      {figure.map(
        (thing, id) =>
          thing &&
          thing.kind !== "point" && (
            <Shape
              key={id}
              thing={thing}
              lens={lens}
              given={id < first}
              still={still || id === byHand}
              lit={id === lit}
              arcs={arcsOf(id)}
            />
          ),
      )}
      {span?.every((p) => p !== null) && (
        <line className="ruler-width" x1={span[0][0]} y1={span[0][1]} x2={span[1][0]} y2={span[1][1]} />
      )}
      {figure.map((thing, id) => {
        if (thing?.kind !== "point") return null;
        const [x, y] = toPixels(lens, thing.at);
        const step = steps[id - first] as Step | undefined;
        const how = !step || plain ? "given" : "at" in step ? "by-eye" : "exact";
        const [dx, dy] = [x - heart[0], y - heart[1]];
        const long = Math.sqrt(dx * dx + dy * dy);
        const away = long < 1 ? [0.7, -0.7] : [dx / long, dy / long];
        // Not past the edge, where the letter would be cut off.
        const [out, up] = [
          Math.abs(x + away[0] * 22 - lens.width / 2) > lens.width / 2 - 10 ? -away[0] : away[0],
          Math.abs(y + away[1] * 22 - lens.height / 2) > lens.height / 2 - 12 ? -away[1] : away[1],
        ];
        return (
          <g key={id} className={`ruler-point ${how}`}>
            {id === lit && <circle className="ruler-lit" cx={x} cy={y} r={13} />}
            {how === "exact" && <circle className="ring" cx={x} cy={y} r={9} />}
            <circle className="dot" cx={x} cy={y} r={how === "by-eye" ? 6 : 5} />
            {id === mark && (
              // Above the point, unless its letter is there.
              <path
                className="ruler-mark"
                d={up < -0.3 ? `M${x} ${y + 12} l-7 12 h14Z` : `M${x} ${y - 12} l-7 -12 h14Z`}
              />
            )}
            <text x={x + out * 22} y={y + up * 22 + 6}>
              {letterOf(start, steps, id)}
            </text>
          </g>
        );
      })}
    </>
  );
}

interface ShapeProps {
  thing: Thing;
  lens: Lens;
  given: boolean;
  still: boolean;
  lit: boolean;
  arcs: string[] | null;
}
function Shape({ thing, lens, given, still, lit, arcs }: ShapeProps) {
  const drawn = {
    initial: given || still ? false : { pathLength: 0 },
    animate: { pathLength: 1 },
    transition: { duration: 0.5 },
  };
  if (arcs) return arcs.map((d, i) => <path key={i} className="ruler-circle" d={d} />);
  if (thing.kind === "circle") {
    const [cx, cy] = toPixels(lens, thing.center);
    return (
      <motion.circle
        className={`ruler-circle${lit ? " lit" : ""}`}
        cx={cx}
        cy={cy}
        r={Math.sqrt(thing.r2) * lens.unit}
        {...drawn}
      />
    );
  }
  if (thing.kind === "point") return null;
  const [[x1, y1], [x2, y2]] = [toPixels(lens, thing.a), toPixels(lens, thing.b)];
  // Far enough past both points to leave the board.
  const far = (3 * (lens.width + lens.height)) / Math.max(1, Math.sqrt((x2 - x1) ** 2 + (y2 - y1) ** 2));
  const [back, on] = [thing.extent === "line" ? far : 0, thing.extent === "segment" ? 0 : far];
  return (
    <g
      className={`${!given ? "ruler-line" : thing.extent === "line" ? "ruler-given whole" : "ruler-given"}${lit ? " lit" : ""}`}
    >
      {(back > 0 || on > 0) && (
        <line
          className="past"
          x1={x1 - back * (x2 - x1)}
          y1={y1 - back * (y2 - y1)}
          x2={x2 + on * (x2 - x1)}
          y2={y2 + on * (y2 - y1)}
        />
      )}
      <motion.line x1={x1} y1={y1} x2={x2} y2={y2} {...drawn} />
    </g>
  );
}
