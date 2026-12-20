import { LaTeX, Line, MovablePoint, Polygon, Vector } from "mafs";
import { useEffect } from "react";
import { Scene2D, Stage } from "../../components/Stage";
import { Tex } from "../../components/Tex";
import { lerp, useTween } from "../../core/animation";
import { defineVisualization } from "../../core/defineVisualization";
import type { Point2, VisualizationProps } from "../../core/types";
import { C, MANIM, ROLE } from "../../theme/colors";
import meta from "./meta";

const entry = (tex: string, def: number) =>
  ({ type: "number", label: tex, tex, default: def, min: -3, max: 3, step: 0.1 }) as const;

const params = {
  a: entry("a", 1),
  b: entry("b", 1),
  c: entry("c", 0),
  d: entry("d", 1),
  showVector: { type: "boolean", label: "Show vector v", tex: "\\text{Show } \\vec{v}", default: true },
  v: { type: "point", label: "Vector v", tex: "\\vec{v}", default: [-1, 2] },
  showDeterminant: { type: "boolean", label: "Show determinant (area)", default: false },
} as const;

const GRID_N = 16;
const fmt = (n: number) => (Math.abs(n) < 0.005 ? "0" : Number(n.toFixed(2)).toString());

function LinearTransformation({ params: p, setParam, isLocked }: VisualizationProps<typeof params>) {
  // t = 0: identity, t = 1: the full matrix. Interpolating linearly, like Manim's ApplyMatrix.
  const [t, animateTo, setT] = useTween(0, { duration: 1.6 });
  useEffect(() => {
    const timer = setTimeout(() => animateTo(1), 500);
    return () => clearTimeout(timer);
  }, [animateTo]);

  const m = [lerp(1, p.a, t), lerp(0, p.b, t), lerp(0, p.c, t), lerp(1, p.d, t)];
  const apply = ([x, y]: Point2): Point2 => [m[0] * x + m[1] * y, m[2] * x + m[3] * y];
  const det = p.a * p.d - p.b * p.c;

  const lines = [];
  for (let k = -GRID_N; k <= GRID_N; k++) {
    const axis = k === 0;
    const color = axis ? C.WHITE : MANIM.BLUE_D;
    const weight = axis ? 2.5 : 1.5;
    lines.push(
      <Line.Segment key={`v${k}`} point1={apply([k, -GRID_N])} point2={apply([k, GRID_N])} color={color} weight={weight} />,
      <Line.Segment key={`h${k}`} point1={apply([-GRID_N, k])} point2={apply([GRID_N, k])} color={color} weight={weight} />,
    );
  }

  const iHat = apply([1, 0]);
  const jHat = apply([0, 1]);
  const vOut = apply(p.v);

  const matrixTex =
    `\\begin{bmatrix} \\color{${ROLE.iHat}}{${fmt(p.a)}} & \\color{${ROLE.jHat}}{${fmt(p.b)}} \\\\ ` +
    `\\color{${ROLE.iHat}}{${fmt(p.c)}} & \\color{${ROLE.jHat}}{${fmt(p.d)}} \\end{bmatrix}`;

  const overlay = (
    <>
      <div style={{ position: "absolute", top: 16, left: 20, background: "rgba(0,0,0,0.75)", padding: "6px 12px", borderRadius: 6 }}>
        <Tex block>{matrixTex}</Tex>
        {p.showDeterminant && (
          <Tex block>{`\\det = \\color{${C.YELLOW}}{${fmt(det)}}`}</Tex>
        )}
      </div>
      <div className="row" style={{ position: "absolute", bottom: 16, left: 20 }}>
        <button className="primary" onClick={() => (setT(0), animateTo(1))}>
          ▶ Apply transformation
        </button>
        <button onClick={() => animateTo(0, { duration: 1 })}>Undo</button>
      </div>
    </>
  );

  return (
    <Stage overlay={overlay}>
      <Scene2D x={[-6, 6]} y={[-3.375, 3.375]}>
        {/* Faint copy of the original grid, as in 3b1b's linear algebra series */}
        {Array.from({ length: 2 * 9 + 1 }, (_, i) => i - 9).map((k) => (
          <g key={`bg${k}`} opacity={0.35}>
            <Line.Segment point1={[k, -9]} point2={[k, 9]} color={MANIM.GREY_D} weight={1} />
            <Line.Segment point1={[-9, k]} point2={[9, k]} color={MANIM.GREY_D} weight={1} />
          </g>
        ))}
        {lines}

        {p.showDeterminant && (
          <Polygon points={[[0, 0], iHat, apply([1, 1]), jHat]} color={C.YELLOW} fillOpacity={0.3} weight={2} />
        )}

        <Vector tip={iHat} color={ROLE.iHat} weight={3} />
        <Vector tip={jHat} color={ROLE.jHat} weight={3} />
        <LaTeX at={[iHat[0] + 0.25, iHat[1] - 0.35]} tex="\hat{\imath}" color={ROLE.iHat} />
        <LaTeX at={[jHat[0] - 0.35, jHat[1] + 0.25]} tex="\hat{\jmath}" color={ROLE.jHat} />

        {p.showVector && (
          <>
            <Vector tip={vOut} color={ROLE.vector} weight={3} />
            <LaTeX at={[vOut[0] + 0.3, vOut[1] + 0.3]} tex="\vec{v}" color={ROLE.vector} />
            {!isLocked("v") && t < 0.01 && (
              <MovablePoint
                point={p.v}
                color={ROLE.vector}
                onMove={([x, y]) => setParam("v", [Math.round(x * 2) / 2, Math.round(y * 2) / 2])}
              />
            )}
          </>
        )}
      </Scene2D>
    </Stage>
  );
}

export default defineVisualization({ meta, params, Component: LinearTransformation });
