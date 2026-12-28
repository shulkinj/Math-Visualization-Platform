import { Label } from "../../components/thumbnail";
import { defineThumbnail } from "../../core/defineVisualization";
import { during } from "../../core/easing";
import { C, MANIM } from "../../theme/colors";

const x = { text: "x", italic: true };
const CARDS = [
  { words: ["2", x, " + 5"], fake: true },
  { words: ["2", x, " + 10"], fake: false },
  { words: [x, " + 10"], fake: true },
];

/** One expression, three that claim to equal it, and the fakes crossed out. */
export default defineThumbnail({
  seconds: 4,
  draw: (t) => (
    <>
      <Label x={80} y={26} size={18}>
        {["2(", x, " + 5)"]}
      </Label>
      {CARDS.map(({ words, fake }, i) => {
        const dealt = during(t, 0.08 + i * 0.1, 0.24 + i * 0.1);
        const told = during(t, 0.6 + (fake ? i * 0.06 : 0.2), 0.7 + (fake ? i * 0.06 : 0.2));
        const color = told > 0.5 ? (fake ? C.RED : C.GREEN) : C.BLUE;
        const left = 7 + i * 50;
        return (
          <g key={i} opacity={dealt} transform={`translate(0 ${(14 * (1 - dealt)).toFixed(2)})`}>
            <rect x={left} y={45} width={46} height={28} rx={5} fill={color} fillOpacity={0.14} stroke={color} />
            <Label x={left + 23} y={63} size={11.5} color={fake && told > 0.5 ? MANIM.GREY_B : C.WHITE}>
              {words}
            </Label>
            {fake && (
              <line
                x1={left + 5}
                x2={left + 5 + 36 * told}
                y1={59}
                y2={59}
                stroke={C.RED}
                strokeWidth={1.8}
                opacity={told}
              />
            )}
          </g>
        );
      })}
    </>
  ),
});
