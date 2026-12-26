import { Axis, Label } from "../../components/thumbnail";
import { defineThumbnail } from "../../core/defineVisualization";
import { during } from "../../core/easing";
import { C } from "../../theme/colors";

const Y = 52;
const at = (n: number) => 44 + n * 32;

/** Half an ellipse from `a` to `b`, drawn up to `progress`. */
function Jump({ a, b, height, color, progress }: { a: number; b: number; height: number; color: string; progress: number }) {
  const points = Array.from({ length: 25 }, (_, i) => {
    const s = (i / 24) * progress;
    return `${(at(a) + (at(b) - at(a)) * s).toFixed(1)},${(Y - height * Math.sin(Math.PI * s)).toFixed(1)}`;
  });
  return <polyline points={points.join(" ")} fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" />;
}

/** Three jumps away from home, and one jump back. */
export default defineThumbnail({
  seconds: 4,
  draw: (t) => {
    const out = [0, 1, 2].map((i) => during(t, 0.05 + i * 0.14, 0.19 + i * 0.14));
    const back = during(t, 0.58, 0.88);
    const place = out[0] + out[1] + out[2] - 3 * back;
    return (
      <>
        <Axis y={Y} at={at} from={-1} to={3} />
        {out.map((p, i) => (p > 0 ? <Jump key={i} a={i} b={i + 1} height={14} color={C.BLUE} progress={p} /> : null))}
        {back > 0 && <Jump a={3} b={0} height={-26} color={C.GOLD} progress={back} />}
        <circle cx={at(0)} cy={Y} r={6} fill="none" stroke={C.GREEN} strokeWidth={1.5} />
        <circle cx={at(place)} cy={Y} r={3.5} fill={C.WHITE} />
        <Label x={at(1.5)} y={24} size={13} color={C.BLUE} opacity={out[2]}>
          +3
        </Label>
        <Label x={at(2.75)} y={82} size={13} color={C.GOLD} opacity={back}>
          −3
        </Label>
      </>
    );
  },
});
