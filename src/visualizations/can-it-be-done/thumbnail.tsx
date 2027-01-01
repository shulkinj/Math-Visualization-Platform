import { Label } from "../../components/thumbnail";
import { defineThumbnail } from "../../core/defineVisualization";
import { during } from "../../core/easing";
import { C } from "../../theme/colors";

const SQUARE = 19;
const [LEFT, TOP] = [42, 7];
const CUT = [0, 15];
/** Dominoes that go down one after another, and leave two squares for the question. */
const DOMINOES = [
  [1, 2],
  [4, 5],
  [8, 12],
  [9, 13],
  [3, 7],
  [10, 11],
];
const LEFT_OVER = [6, 14];
const at = (s: number) => [LEFT + (s % 4) * SQUARE, TOP + Math.floor(s / 4) * SQUARE] as const;

/** Dominoes cover a board with two corners gone, all but two squares. */
export default defineThumbnail({
  seconds: 4.5,
  draw: (t) => {
    const asked = during(t, 0.76, 0.86);
    return (
      <>
        {Array.from({ length: 16 }, (_, s) => {
          const [x, y] = at(s);
          const gone = CUT.includes(s);
          return (
            <rect
              key={s}
              x={x + 0.6}
              y={y + 0.6}
              width={SQUARE - 1.2}
              height={SQUARE - 1.2}
              rx={2}
              fill={gone ? "none" : "#3a3560"}
              stroke={gone ? "#55507c" : "none"}
              strokeDasharray="2.4 2.4"
            />
          );
        })}
        {DOMINOES.map(([a, b], i) => {
          const down = during(t, 0.05 + i * 0.11, 0.14 + i * 0.11);
          const [[x1, y1], [x2, y2]] = [at(a), at(b)];
          return (
            <rect
              key={a}
              x={x1 + 2.2}
              y={y1 + 2.2 - (1 - down) * 7}
              width={x2 - x1 + SQUARE - 4.4}
              height={y2 - y1 + SQUARE - 4.4}
              rx={4}
              fill={C.BLUE}
              opacity={down}
            />
          );
        })}
        {LEFT_OVER.map((s) => {
          const [x, y] = at(s);
          return (
            <g key={s} opacity={asked}>
              <Label x={x + SQUARE / 2} y={y + SQUARE / 2 + 4.6} size={13} color={C.YELLOW}>
                ?
              </Label>
            </g>
          );
        })}
      </>
    );
  },
});
