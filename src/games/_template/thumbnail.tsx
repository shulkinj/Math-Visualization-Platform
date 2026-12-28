import { Label } from "../../components/thumbnail";
import { defineThumbnail } from "../../core/defineVisualization";
import { during } from "../../core/easing";
import { C } from "../../theme/colors";

/** Its moving picture on the Play page. docs/ADDING_ACTIVITIES.md has the rules. */
export default defineThumbnail({
  seconds: 3,
  draw: (t) => (
    <>
      <Label x={80} y={52} size={24} color={C.YELLOW}>
        12
      </Label>
      {["2", "3", "4", "6"].map((n, i) => (
        <Label
          key={n}
          x={26 + i * 36}
          y={82}
          size={16}
          color={C.BLUE}
          opacity={during(t, 0.1 + i * 0.2, 0.3 + i * 0.2)}
        >
          {n}
        </Label>
      ))}
    </>
  ),
});
