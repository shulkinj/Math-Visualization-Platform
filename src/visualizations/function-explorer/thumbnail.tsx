import { defineThumbnail } from "../../core/defineVisualization";
import { during, lerp } from "../../core/easing";
import { C, MANIM, ROLE } from "../../theme/colors";

const f = (x: number) => 0.2 * x ** 3 - x;
const slope = (x: number) => 0.6 * x ** 2 - 1;
const px = (x: number) => 80 + x * 20;
const py = (y: number) => 45 - y * 20;

const GRID = [-3, -2, -1, 0, 1, 2, 3];
const CURVE = Array.from({ length: 61 }, (_, i) => -3 + i / 10)
  .map((x) => `${px(x).toFixed(1)},${py(f(x)).toFixed(1)}`)
  .join(" ");

/** A tangent line slides along the curve. */
export default defineThumbnail({
  seconds: 4,
  draw: (t) => {
    const x = lerp(-2.3, 1.9, during(t, 0.05, 0.95));
    const end = (dx: number) => ({ x: px(x + dx), y: py(f(x) + slope(x) * dx) });
    const [a, b] = [end(-6), end(6)];
    return (
      <>
        {GRID.map((n) => (
          <g key={n} stroke={n === 0 ? C.WHITE : MANIM.BLUE_E} strokeWidth={n === 0 ? 1.2 : 0.6}>
            <line x1={px(n)} x2={px(n)} y1={0} y2={90} />
            <line x1={0} x2={160} y1={py(n)} y2={py(n)} />
          </g>
        ))}
        <polyline points={CURVE} fill="none" stroke={C.BLUE} strokeWidth={2.5} />
        <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={ROLE.tangent} strokeWidth={1.8} />
        <circle cx={px(x)} cy={py(f(x))} r={4} fill={ROLE.tangent} />
      </>
    );
  },
});
