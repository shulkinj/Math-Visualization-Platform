import { Label } from "../../components/thumbnail";
import { defineThumbnail } from "../../core/defineVisualization";
import { during } from "../../core/easing";
import { C } from "../../theme/colors";

/** 5 + 2 × 3, worked out in both orders. */
export default defineThumbnail({
  seconds: 4.5,
  draw: (t) => {
    const plus = during(t, 0.08, 0.2);
    const times = during(t, 0.5, 0.62);
    const way = (x: number, color: string, from: number, line: string, answer: string) => (
      <>
        <line
          x1={80 + (x - 80) * 0.3}
          y1={36}
          x2={80 + (x - 80) * (0.3 + 0.5 * during(t, from, from + 0.12))}
          y2={36 + 9 * during(t, from, from + 0.12)}
          stroke={color}
          strokeWidth={1.2}
          opacity={during(t, from, from + 0.06)}
        />
        <Label x={x} y={58} size={12} opacity={during(t, from + 0.08, from + 0.18)}>
          {line}
        </Label>
        <Label x={x} y={78} size={17} color={color} opacity={during(t, from + 0.2, from + 0.32)}>
          {answer}
        </Label>
      </>
    );
    return (
      <>
        <circle cx={63} cy={22} r={9} fill={C.BLUE} fillOpacity={0.12 + 0.35 * plus} stroke={C.BLUE} strokeOpacity={plus} />
        <circle cx={97} cy={22} r={9} fill={C.GOLD} fillOpacity={0.12 + 0.35 * times} stroke={C.GOLD} strokeOpacity={times} />
        {["5", "+", "2", "×", "3"].map((s, i) => (
          <Label key={i} x={46 + i * 17} y={27.5} size={17}>
            {s}
          </Label>
        ))}
        {way(42, C.BLUE, 0.15, "7 × 3", "21")}
        {way(118, C.GOLD, 0.57, "5 + 6", "11")}
      </>
    );
  },
});
