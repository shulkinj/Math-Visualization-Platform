import { Label } from "../../components/thumbnail";
import { defineThumbnail } from "../../core/defineVisualization";
import { during, lerp } from "../../core/easing";
import { C, MANIM } from "../../theme/colors";

const x = { text: "x", italic: true, color: C.YELLOW };

/** x + 3 = 10. The 3 is picked up, crosses over as −3, and leaves x by itself. */
export default defineThumbnail({
  seconds: 4,
  draw: (t) => {
    const move = during(t, 0.2, 0.55);
    const join = during(t, 0.65, 0.8);
    const slide = lerp(0, 32, move);
    return (
      <>
        <Label x={86} y={20} size={11} color={MANIM.GREY_C} opacity={during(t, 0.8, 1)}>
          {[{ text: "x", italic: true }, " + 3 = 10"]}
        </Label>
        <Label x={32 + slide} y={52} size={24}>
          {x}
        </Label>
        <Label x={86} y={52} size={24}>
          =
        </Label>
        <Label x={110} y={52} size={24} opacity={1 - join}>
          10
        </Label>
        <Label x={lerp(57, 138, move)} y={52 - 30 * Math.sin(Math.PI * move)} size={24} color={C.BLUE} opacity={1 - join}>
          {move < 0.5 ? "+ 3" : "− 3"}
        </Label>
        <Label x={108} y={52} size={24} opacity={during(t, 0.76, 0.92)}>
          7
        </Label>
      </>
    );
  },
});
