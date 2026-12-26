import { Axis, Label } from "../../components/thumbnail";
import { defineThumbnail } from "../../core/defineVisualization";
import { during, lerp } from "../../core/easing";
import { C } from "../../theme/colors";

const Y = 58;
const at = (n: number) => 80 + n * 18;

/** 1 and 3, multiplied by something that slides from 1 to −1. */
export default defineThumbnail({
  seconds: 4,
  draw: (t) => {
    const k = lerp(1, -1, during(t, 0.15, 0.85));
    const order = Math.abs(k) < 0.04 ? "=" : k > 0 ? "<" : ">";
    return (
      <>
        <Label x={80} y={28} size={20}>
          {[{ text: "a", italic: true, color: C.BLUE }, ` ${order} `, { text: "b", italic: true, color: C.GOLD }]}
        </Label>
        <Axis y={Y} at={at} from={-4} to={4} labels={[0]} />
        <line x1={at(k)} x2={at(3 * k)} y1={Y} y2={Y} stroke={C.TEAL} strokeWidth={3} />
        <circle cx={at(k)} cy={Y} r={4.5} fill={C.BLUE} />
        <circle cx={at(3 * k)} cy={Y} r={4.5} fill={C.GOLD} />
      </>
    );
  },
});
