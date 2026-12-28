import { Label } from "../../components/thumbnail";
import { defineThumbnail } from "../../core/defineVisualization";
import { during } from "../../core/easing";
import { C, MANIM } from "../../theme/colors";

const SQUARE = 20;
const [LEFT, TOP] = [40, 5];
/** Where the knight goes, as columns and rows. The last circle stays empty, for students to wonder about. */
const START = [0, 2];
const STOPS = [
  [1, 0],
  [3, 1],
  [1, 2],
];
const EMPTY = [2, 0];
const at = ([col, row]: readonly number[]) => [LEFT + (col + 0.5) * SQUARE, TOP + (row + 0.5) * SQUARE];

/** A knight lands on one circle after another. */
export default defineThumbnail({
  seconds: 4,
  draw: (t) => {
    const go = STOPS.map((_, i) => during(t, 0.12 + i * 0.27, 0.32 + i * 0.27));
    const path = [START, ...STOPS].map(at);
    let [x, y] = path[0];
    go.forEach((g, i) => {
      x += (path[i + 1][0] - path[i][0]) * g;
      y += (path[i + 1][1] - path[i][1]) * g;
    });
    return (
      <>
        {Array.from({ length: 16 }, (_, i) => {
          const [col, row] = [i % 4, Math.floor(i / 4)];
          return (
            <rect
              key={i}
              x={LEFT + col * SQUARE}
              y={TOP + row * SQUARE}
              width={SQUARE}
              height={SQUARE}
              fill={(col + row) % 2 ? "#241f42" : "#4b4676"}
            />
          );
        })}
        {go.map((g, i) => {
          const [[x1, y1], [x2, y2]] = [path[i], path[i + 1]];
          return (
            <line
              key={i}
              x1={x1}
              y1={y1}
              x2={x1 + (x2 - x1) * g}
              y2={y1 + (y2 - y1) * g}
              stroke={C.BLUE}
              strokeWidth={1.8}
              opacity={g > 0 ? 1 : 0}
            />
          );
        })}
        {[...STOPS, EMPTY].map((s, i) => {
          const [cx, cy] = at(s);
          const on = i < go.length && go[i] >= 1;
          return (
            <g key={i}>
              <circle
                cx={cx}
                cy={cy}
                r={6.8}
                fill={on ? C.BLUE : C.BG}
                stroke={on ? C.BLUE : C.WHITE}
                strokeWidth={1.2}
              />
              {on && (
                <Label x={cx} y={cy + 3.4} size={10} color={C.BG}>
                  {String(i + 1)}
                </Label>
              )}
            </g>
          );
        })}
        {/* Drawn small, up and to the right, so the numbers show. */}
        <g transform={`translate(${x + 1.5} ${y - 11.5}) scale(0.29)`}>
          <path
            d="M11 35 H31 C32 25 32 11 20 7 L18 2.5 L14.5 7.5 C10.5 10 8.5 15.5 5.5 20.5 C4.5 23.5 8 26 11.5 23.5 C13.5 22 16.5 21.5 19 19.5 C18 25.5 11.5 28 11 35 Z"
            fill={C.WHITE}
            stroke={MANIM.BLACK}
            strokeWidth={3}
          />
        </g>
      </>
    );
  },
});
