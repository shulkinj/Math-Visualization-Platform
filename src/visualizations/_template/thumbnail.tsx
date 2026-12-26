import { Axis, Label } from "../../components/thumbnail";
import { defineThumbnail } from "../../core/defineVisualization";
import { during, lerp } from "../../core/easing";
import { C } from "../../theme/colors";

// A few seconds of what students will do, 160 wide and 90 high. Show the idea, not the answer to a built-in puzzle.
// It rests on t = 1. Import only from components/thumbnail, core/easing and theme, because the home page loads it.
const at = (n: number) => 80 + n * 20;

export default defineThumbnail({
  seconds: 3,
  draw: (t) => (
    <>
      <Label x={80} y={26} opacity={during(t, 0, 0.3)}>
        {["2", { text: "x", italic: true, color: C.YELLOW }]}
      </Label>
      <Axis y={55} at={at} from={-3} to={3} labels={[0]} />
      <circle cx={at(lerp(1, 2, during(t, 0.3, 0.9)))} cy={55} r={4} fill={C.YELLOW} />
    </>
  ),
});
