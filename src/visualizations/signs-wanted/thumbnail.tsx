import { Label } from "../../components/thumbnail";
import { defineThumbnail } from "../../core/defineVisualization";
import { during } from "../../core/easing";
import { C } from "../../theme/colors";

const STEP = 17;
const at = (place: number) => (place - 2) * STEP;
/** The shared circle is the first in the row and the second in the column. */
const [ROW, COLUMN] = [3, 1];
const NUMBERS = [
  { n: 3, x: 0, y: ROW },
  { n: 8, x: 2, y: ROW },
  { n: 5, x: 4, y: ROW },
  { n: 6, x: COLUMN, y: 0 },
  { n: 7, x: COLUMN, y: 2 },
  { n: 13, x: COLUMN, y: 4 },
];
/** In the order they're filled. The first is =, and it settles both lines. */
const SIGNS = [
  { sign: "=", x: COLUMN, y: ROW, from: 0.15 },
  { sign: "−", x: 3, y: ROW, from: 0.38 },
  { sign: "+", x: COLUMN, y: 1, from: 0.6 },
];

/** A row and a column share a circle. = goes in it, and then both lines can be finished. */
export default defineThumbnail({
  seconds: 4.5,
  draw: (t) => {
    const track = (done: number, color: string) => ({
      rx: 6,
      fill: color,
      fillOpacity: 0.14,
      stroke: C.GREEN,
      strokeWidth: 1.6,
      strokeOpacity: done,
    });
    return (
      <g transform="translate(80 45)">
        <rect
          x={at(0) - 8}
          y={at(ROW) - 8}
          width={4 * STEP + 16}
          height={16}
          {...track(during(t, 0.5, 0.56), C.BLUE)}
        />
        <rect
          x={at(COLUMN) - 8}
          y={at(0) - 8}
          width={16}
          height={4 * STEP + 16}
          {...track(during(t, 0.74, 0.8), C.PURPLE)}
        />
        {NUMBERS.map(({ n, x, y }) => (
          <Label key={n} x={at(x)} y={at(y) + 4.2} size={12}>
            {String(n)}
          </Label>
        ))}
        {SIGNS.map(({ sign, x, y, from }) => {
          const put = during(t, from, from + 0.1);
          const color = sign === "=" ? C.YELLOW : C.WHITE;
          return (
            <g key={sign} transform={`translate(${at(x)} ${at(y)})`}>
              <circle
                r={7.6}
                fill={C.BG}
                stroke={put > 0 ? color : C.WHITE}
                strokeWidth={1.3}
                strokeDasharray={put > 0 ? undefined : "2.4 2.4"}
              />
              <Label x={0} y={-8 * (1 - put) + 4.4} size={13} color={color} opacity={put}>
                {sign}
              </Label>
            </g>
          );
        })}
      </g>
    );
  },
});
