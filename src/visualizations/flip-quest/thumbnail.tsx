import { Label } from "../../components/thumbnail";
import { defineThumbnail } from "../../core/defineVisualization";
import { during } from "../../core/easing";
import { C, MANIM } from "../../theme/colors";

const CHOICES = ["<", ">", "="];

/** The question, and a pointer trying each choice. It never says which is right. */
export default defineThumbnail({
  seconds: 4,
  draw: (t) => {
    const asked = during(t, 0.1, 0.25);
    return (
      <>
        <Label x={80} y={22} size={16}>
          {[{ text: "−1", color: C.BLUE }, " < ", { text: "2", color: C.GOLD }]}
        </Label>
        <Label x={128} y={35} size={12} color={MANIM.GREY_B} opacity={asked}>
          × (−2)
        </Label>
        <Label x={80} y={48} size={16} opacity={asked}>
          {[{ text: "2", color: C.BLUE }, { text: "  ?  ", color: C.YELLOW }, { text: "−4", color: C.GOLD }]}
        </Label>
        {CHOICES.map((c, i) => {
          const from = 0.3 + i * 0.2;
          const lit = during(t, from, from + 0.06) * (1 - during(t, from + 0.16, from + 0.22));
          return (
            <g key={c} opacity={during(t, 0.2, 0.3)}>
              <rect
                x={32 + i * 34}
                y={60}
                width={28}
                height={20}
                rx={4}
                fill={C.BLUE}
                fillOpacity={0.1 + 0.35 * lit}
                stroke={lit > 0.3 ? C.BLUE : MANIM.GREY_D}
              />
              <Label x={46 + i * 34} y={74.5} size={13}>
                {c}
              </Label>
            </g>
          );
        })}
      </>
    );
  },
});
