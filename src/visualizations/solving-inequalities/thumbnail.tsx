import { Axis, Label } from "../../components/thumbnail";
import { defineThumbnail } from "../../core/defineVisualization";
import { during } from "../../core/easing";
import { C } from "../../theme/colors";

const Y = 62;
const at = (n: number) => 62 + n * 18;
const x = { text: "x", italic: true, color: C.YELLOW };

/** x + 2 < 5 becomes x < 3, and its solutions fill the number line. */
export default defineThumbnail({
  seconds: 4,
  draw: (t) => {
    const swap = during(t, 0.2, 0.42);
    const ray = during(t, 0.55, 0.92);
    return (
      <>
        <Label x={80} y={32 - 8 * swap} size={20} opacity={1 - swap}>
          {[x, " + 2 < 5"]}
        </Label>
        <Label x={80} y={40 - 8 * swap} size={20} opacity={during(t, 0.3, 0.5)}>
          {[x, " < 3"]}
        </Label>
        <Axis y={Y} at={at} from={-3} to={5} labels={[0, 3]} />
        <line
          x1={at(3)}
          x2={at(3) - (at(3) - 8) * ray}
          y1={Y}
          y2={Y}
          stroke={C.GREEN}
          strokeWidth={4}
          strokeLinecap="round"
          opacity={ray > 0 ? 1 : 0}
        />
        {ray > 0.95 && <path d={`M4 ${Y} l8 -5 v10 z`} fill={C.GREEN} />}
        <circle cx={at(3)} cy={Y} r={4} fill={C.BG} stroke={C.GREEN} strokeWidth={2} opacity={during(t, 0.45, 0.55)} />
      </>
    );
  },
});
