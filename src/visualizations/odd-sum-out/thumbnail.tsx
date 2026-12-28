import { Label } from "../../components/thumbnail";
import { defineThumbnail } from "../../core/defineVisualization";
import { during } from "../../core/easing";
import { C } from "../../theme/colors";

const MIDDLE = [80, 47];
const REACH = 27;
/** Each number's place in the diamond, and then in 9 + 3 = 12. The 14 isn't needed. */
const NUMBERS = [
  { n: 3, from: [REACH, 0], to: 0, part: true },
  { n: 14, from: [0, REACH], to: null },
  { n: 9, from: [-REACH, 0], to: -34, part: true },
  { n: 12, from: [0, -REACH], to: 34 },
];

/** Four numbers in a diamond. Two of them join up, and simplify to a third. */
export default defineThumbnail({
  seconds: 4.5,
  draw: (t) => {
    const join = during(t, 0.16, 0.36);
    const merge = during(t, 0.58, 0.74);
    const signs = during(t, 0.36, 0.42) * (1 - during(t, 0.56, 0.62));
    const [cx, cy] = MIDDLE;
    return (
      <>
        <rect
          x={-32}
          y={-32}
          width={64}
          height={64}
          rx={10}
          fill={C.WHITE}
          opacity={0.09}
          transform={`translate(${cx} ${cy}) rotate(45) scale(${1 - 0.45 * merge})`}
        />
        {["+", "="].map((sign, i) => (
          <g key={sign} opacity={signs}>
            <Label x={cx - 17 + i * 34} y={cy + 4.5} size={13} color={C.WHITE}>
              {sign}
            </Label>
          </g>
        ))}
        {NUMBERS.map(({ n, from, to, part }) => {
          const x = cx + from[0] * (1 - join) + (to ?? 0) * join * (1 - merge);
          const y = cy + from[1] * (1 - (to === null ? 0 : join));
          const answer = n === 12;
          const scale = answer ? 1 + 0.45 * merge : 1 - 0.5 * merge;
          const color = answer ? C.BLUE : part ? C.PURPLE : C.WHITE;
          const lit = join > 0 && to !== null;
          return (
            <g
              key={n}
              transform={`translate(${x} ${y}) scale(${scale})`}
              opacity={to === null ? 1 - join : part ? 1 - merge : 1}
            >
              <circle r={11} fill={answer && lit ? C.BLUE : C.BG} stroke={lit ? color : C.WHITE} strokeWidth={1.4} />
              <Label x={0} y={4.2} size={12} color={answer && lit ? C.BG : C.WHITE}>
                {String(n)}
              </Label>
            </g>
          );
        })}
      </>
    );
  },
});
