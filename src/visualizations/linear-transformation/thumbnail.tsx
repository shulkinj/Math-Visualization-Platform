import { defineThumbnail } from "../../core/defineVisualization";
import { during, lerp } from "../../core/easing";
import { C, MANIM, ROLE } from "../../theme/colors";

const UNIT = 20;
const N = 8;

function Arrow({ x, y, color }: { x: number; y: number; color: string }) {
  const angle = (Math.atan2(y, x) * 180) / Math.PI;
  const length = Math.hypot(x, y);
  return (
    <g transform={`rotate(${angle})`} stroke={color} fill={color}>
      <line x2={length - 6} strokeWidth={2.5} />
      <path d={`M${length} 0 l-8 -4 v8 z`} stroke="none" />
    </g>
  );
}

/** The grid shears, taking î and ĵ with it. */
export default defineThumbnail({
  seconds: 3.5,
  draw: (t) => {
    const p = during(t, 0.15, 0.85);
    const m = [lerp(1, 1, p), lerp(0, 1, p), lerp(0, 0.25, p), lerp(1, 1, p)];
    const to = (x: number, y: number) => [UNIT * (m[0] * x + m[1] * y), -UNIT * (m[2] * x + m[3] * y)];
    const line = (key: string, a: number[], b: number[], axis: boolean) => (
      <line
        key={key}
        x1={a[0]}
        y1={a[1]}
        x2={b[0]}
        y2={b[1]}
        stroke={axis ? C.WHITE : MANIM.BLUE_D}
        strokeWidth={axis ? 1.4 : 0.8}
      />
    );
    const [i, j] = [to(1, 0), to(0, 1)];
    return (
      <g transform="translate(80 45)">
        {Array.from({ length: 2 * N + 1 }, (_, n) => n - N).flatMap((k) => [
          line(`v${k}`, to(k, -N), to(k, N), k === 0),
          line(`h${k}`, to(-N, k), to(N, k), k === 0),
        ])}
        <Arrow x={i[0]} y={i[1]} color={ROLE.iHat} />
        <Arrow x={j[0]} y={j[1]} color={ROLE.jHat} />
      </g>
    );
  },
});
