import { Coordinates, Line, MovablePoint, Plot, Point } from "mafs";
import { useMemo, useState } from "react";
import { Scene2D, Stage } from "../../components/Stage";
import { Tex } from "../../components/Tex";
import { defineVisualization } from "../../core/defineVisualization";
import { compileExpression, type CompiledFn } from "../../core/expression";
import type { VisualizationProps } from "../../core/types";
import { C, ROLE } from "../../theme/colors";
import meta from "./meta";

const params = {
  f: { type: "expression", label: "f(x) =", tex: "f(x) =", default: "0.2x^3 - x", hint: "Try sin(x), x^2/4, e^(x/3) or abs(x)." },
  color: { type: "color", label: "Graph colour", default: "BLUE" },
  showTangent: { type: "boolean", label: "Show tangent line", default: true },
  x0: { type: "number", label: "x₀", tex: "x_0", default: 1, min: -7, max: 7, step: 0.01 },
  showDerivative: { type: "boolean", label: "Show f′(x)", tex: "\\text{Show } f'(x)", default: false },
} as const;

const H = 1e-4;
const derivative = (f: CompiledFn) => (x: number) => (f(x + H) - f(x - H)) / (2 * H);
const fmt = (n: number) => (Number.isFinite(n) ? Number(n.toFixed(3)).toString() : "\\text{undefined}");

function FunctionExplorer({ params: p, setParam, isLocked }: VisualizationProps<typeof params>) {
  const compiled = useMemo(() => compileExpression(p.f), [p.f]);
  // Keep drawing the last valid function while the teacher is mid-edit.
  const [goodSrc, setGoodSrc] = useState(p.f);
  if (compiled.ok && goodSrc !== p.f) setGoodSrc(p.f);
  const good = useMemo(() => (goodSrc === p.f ? compiled : compileExpression(goodSrc)), [goodSrc, p.f, compiled]);
  const f = useMemo<CompiledFn>(() => (good.ok ? good.fn : () => NaN), [good]);
  const tex = good.ok ? good.tex : "?";
  const df = useMemo(() => derivative(f), [f]);

  const y0 = f(p.x0);
  const slope = df(p.x0);
  const graphColor = C[p.color];

  const overlay = (
    <div style={{ position: "absolute", top: 16, left: 20, background: "rgba(0,0,0,0.75)", padding: "6px 12px", borderRadius: 6 }}>
      <Tex block>{`f(x) = \\color{${graphColor}}{${tex}}`}</Tex>
      {p.showTangent && <Tex block>{`f'(\\color{${C.YELLOW}}{${fmt(p.x0)}}) = ${fmt(slope)}`}</Tex>}
      {!compiled.ok && <div className="control-error">{compiled.error}</div>}
    </div>
  );

  return (
    <Stage overlay={overlay}>
      <Scene2D>
        <Coordinates.Cartesian subdivisions={2} xAxis={{ lines: 1, labels: (n) => (n % 2 === 0 ? n : "") }} yAxis={{ lines: 1, labels: (n) => (n % 2 === 0 ? n : "") }} />
        {p.showDerivative && <Plot.OfX y={df} color={ROLE.derivative} weight={3} opacity={0.8} />}
        <Plot.OfX y={f} color={graphColor} weight={4} />
        {p.showTangent && Number.isFinite(y0) && Number.isFinite(slope) && (
          <>
            <Line.ThroughPoints point1={[p.x0, y0]} point2={[p.x0 + 1, y0 + slope]} color={C.YELLOW} weight={3} />
            {isLocked("x0") ? (
              <Point x={p.x0} y={y0} color={C.YELLOW} />
            ) : (
              <MovablePoint
                point={[p.x0, y0]}
                color={C.YELLOW}
                constrain={([x]) => [x, f(x)]}
                onMove={([x]) => setParam("x0", Math.max(-7, Math.min(7, Math.round(x * 100) / 100)))}
              />
            )}
          </>
        )}
      </Scene2D>
    </Stage>
  );
}

export default defineVisualization({ meta, params, Component: FunctionExplorer });
