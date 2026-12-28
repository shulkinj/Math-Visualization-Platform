import { Label } from "../../components/thumbnail";
import { defineThumbnail } from "../../core/defineVisualization";
import { during } from "../../core/easing";
import { C } from "../../theme/colors";

const NUMBERS = [12, 3, 14, 9];
const UNIT = 7;
const LEFT = 38;

/** Two of the four numbers slide end to end, and match a third. */
export default defineThumbnail({
  seconds: 4,
  draw: (t) => {
    const go = [during(t, 0.12, 0.38), during(t, 0.4, 0.66)];
    const match = during(t, 0.68, 0.8);
    const bar = (n: number, from: number, y: number, g: number, color: string) => (
      <g transform={`translate(${LEFT + from * UNIT + (1 - g) * 40} ${y})`} opacity={g}>
        <rect width={n * UNIT} height={15} rx={2} fill={color} fillOpacity={0.35} stroke={color} strokeWidth={1.3} />
        <Label x={(n * UNIT) / 2} y={11.2} size={10} color={C.WHITE}>
          {String(n)}
        </Label>
      </g>
    );
    return (
      <>
        {NUMBERS.map((n, i) => {
          const x = 27 + i * 28;
          const on = n === 12 && match > 0.5;
          return (
            <g key={n}>
              <rect
                x={x}
                y={8}
                width={22}
                height={22}
                rx={5}
                fill={on ? C.BLUE : C.BG}
                stroke={on ? C.BLUE : C.WHITE}
                strokeWidth={1.2}
              />
              <Label x={x + 11} y={23.4} size={12} color={on ? C.BG : C.WHITE}>
                {String(n)}
              </Label>
            </g>
          );
        })}
        {bar(12, 0, 42, 1, C.BLUE)}
        {bar(3, 0, 60, go[0], C.PURPLE)}
        {bar(9, 3, 60, go[1], C.PURPLE)}
      </>
    );
  },
});
