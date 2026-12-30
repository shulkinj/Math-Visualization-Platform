import { motion, useReducedMotion } from "motion/react";
import { givenCount, letterOf, type Figure, type Start, type Step, type Thing } from "../../core/constructions";
import { toPixels, type Lens } from "./lens";

interface SceneProps {
  lens: Lens;
  start: Start;
  steps: readonly Step[];
  figure: Figure;
  /** Points the compass is set to. */
  width?: readonly [number, number] | null;
  /** Corners to join up, for the figure being made. */
  outline?: readonly number[];
}

/** Everything made so far. How each point was made shows in its shape: a ring is exact, and a hollow dot is by eye. */
export function Scene({ lens, start, steps, figure, width, outline }: SceneProps) {
  const still = useReducedMotion() ?? false;
  const first = givenCount(start);
  const place = (id: number) => {
    const thing = figure[id];
    return thing?.kind === "point" ? toPixels(lens, thing.at) : null;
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
          thing.kind !== "point" && <Shape key={id} thing={thing} lens={lens} given={id < first} still={still} />,
      )}
      {span?.every((p) => p !== null) && (
        <line className="ruler-width" x1={span[0][0]} y1={span[0][1]} x2={span[1][0]} y2={span[1][1]} />
      )}
      {figure.map((thing, id) => {
        if (thing?.kind !== "point") return null;
        const [x, y] = toPixels(lens, thing.at);
        const step = steps[id - first] as Step | undefined;
        const how = !step ? "given" : "at" in step ? "by-eye" : "exact";
        const [dx, dy] = [x - heart[0], y - heart[1]];
        const long = Math.sqrt(dx * dx + dy * dy);
        const [out, up] = long < 1 ? [0.7, -0.7] : [dx / long, dy / long];
        return (
          <g key={id} className={`ruler-point ${how}`}>
            {how === "exact" && <circle className="ring" cx={x} cy={y} r={9} />}
            <circle className="dot" cx={x} cy={y} r={how === "by-eye" ? 6 : 5} />
            <text x={x + out * 22} y={y + up * 22 + 6}>
              {letterOf(start, steps, id)}
            </text>
          </g>
        );
      })}
    </>
  );
}

function Shape({ thing, lens, given, still }: { thing: Thing; lens: Lens; given: boolean; still: boolean }) {
  const drawn = {
    initial: given || still ? false : { pathLength: 0 },
    animate: { pathLength: 1 },
    transition: { duration: 0.5 },
  };
  if (thing.kind === "circle") {
    const [cx, cy] = toPixels(lens, thing.center);
    return <motion.circle className="ruler-circle" cx={cx} cy={cy} r={Math.sqrt(thing.r2) * lens.unit} {...drawn} />;
  }
  if (thing.kind === "point") return null;
  const [[x1, y1], [x2, y2]] = [toPixels(lens, thing.a), toPixels(lens, thing.b)];
  // Far enough past both points to leave the board.
  const far = (3 * (lens.width + lens.height)) / Math.max(1, Math.sqrt((x2 - x1) ** 2 + (y2 - y1) ** 2));
  const [back, on] = [thing.extent === "line" ? far : 0, thing.extent === "segment" ? 0 : far];
  return (
    <g className={given ? "ruler-given" : "ruler-line"}>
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
