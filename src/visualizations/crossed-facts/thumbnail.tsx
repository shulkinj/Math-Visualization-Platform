import { Label } from "../../components/thumbnail";
import { defineThumbnail } from "../../core/defineVisualization";
import { during } from "../../core/easing";
import { C } from "../../theme/colors";

const STEP = 29;
const HALF = 9;
const at = (place: number) => (place - 1) * STEP;
/** 4 + 9 = 13 along the top, and 13 − 4 = 9 down from the end of it. The 13 and what's below it come in turn. */
const SQUARES = [
  { n: 4, x: 0, y: 0 },
  { n: 9, x: 1, y: 0 },
  { n: 13, x: 2, y: 0, from: 0.15 },
  { n: 4, x: 2, y: 1, from: 0.42 },
  { n: 9, x: 2, y: 2, from: 0.62 },
];
const SIGNS = [
  { sign: "+", x: 0.5, y: 0 },
  { sign: "=", x: 1.5, y: 0 },
  { sign: "−", x: 2, y: 0.5 },
  { sign: "=", x: 2, y: 1.5 },
];

/** Two facts share a square, and its number works in both. */
export default defineThumbnail({
  seconds: 4.5,
  draw: (t) => {
    const track = (done: number, color: string) => ({
      rx: 5,
      fill: color,
      fillOpacity: 0.16,
      stroke: C.GREEN,
      strokeWidth: 1.6,
      strokeOpacity: done,
    });
    const long = 2 * STEP + 2 * HALF + 4;
    const wide = 2 * HALF + 4;
    return (
      <g transform="translate(80 45)">
        <rect
          x={at(0) - HALF - 2}
          y={at(0) - HALF - 2}
          width={long}
          height={wide}
          {...track(during(t, 0.27, 0.33), C.BLUE)}
        />
        <rect
          x={at(2) - HALF - 2}
          y={at(0) - HALF - 2}
          width={wide}
          height={long}
          {...track(during(t, 0.74, 0.8), C.PURPLE)}
        />
        {SIGNS.map(({ sign, x, y }, i) => (
          <Label key={i} x={at(x)} y={at(y) + 4} size={12}>
            {sign}
          </Label>
        ))}
        {SQUARES.map(({ n, x, y, from }, i) => {
          const put = from === undefined ? 1 : during(t, from, from + 0.1);
          return (
            <g key={i} transform={`translate(${at(x)} ${at(y)})`}>
              <rect
                x={-HALF}
                y={-HALF}
                width={2 * HALF}
                height={2 * HALF}
                rx={3.5}
                fill={C.BG}
                stroke={from !== undefined && put > 0 ? C.YELLOW : C.WHITE}
                strokeWidth={1.3}
                strokeDasharray={put > 0 ? undefined : "2.6 2.6"}
              />
              <Label x={0} y={-8 * (1 - put) + 4.2} size={12} opacity={put}>
                {String(n)}
              </Label>
            </g>
          );
        })}
      </g>
    );
  },
});
