import { Label } from "../../components/thumbnail";
import { defineThumbnail } from "../../core/defineVisualization";
import { during } from "../../core/easing";
import { C } from "../../theme/colors";

const LEFT = 38;
const WIDTH = 108;

function Fraction({ top, bottom, opacity }: { top: number; bottom: number; opacity: number }) {
  return (
    <g opacity={opacity}>
      <Label x={20} y={40} size={16} color={C.BLUE}>
        {String(top)}
      </Label>
      <line x1={13} x2={27} y1={45} y2={45} stroke={C.BLUE} />
      <Label x={20} y={60} size={16} color={C.BLUE}>
        {String(bottom)}
      </Label>
    </g>
  );
}

/** Two of three pieces, then every piece split in two. */
export default defineThumbnail({
  seconds: 3.5,
  draw: (t) => {
    const split = during(t, 0.45, 0.75);
    return (
      <>
        <Fraction top={2} bottom={3} opacity={1 - during(t, 0.5, 0.62)} />
        <Fraction top={4} bottom={6} opacity={during(t, 0.65, 0.8)} />
        {[0, 1].map((i) => (
          <rect
            key={i}
            x={LEFT + (i * WIDTH) / 3}
            y={30}
            width={(WIDTH / 3) * during(t, 0.05 + i * 0.12, 0.2 + i * 0.12)}
            height={30}
            fill={C.BLUE}
            fillOpacity={0.7}
          />
        ))}
        {[1, 2].map((i) => (
          <line key={i} x1={LEFT + (i * WIDTH) / 3} x2={LEFT + (i * WIDTH) / 3} y1={30} y2={60} stroke={C.WHITE} />
        ))}
        {[1, 3, 5].map((i) => (
          <line
            key={i}
            x1={LEFT + (i * WIDTH) / 6}
            x2={LEFT + (i * WIDTH) / 6}
            y1={24}
            y2={24 + 42 * split}
            stroke={C.YELLOW}
            strokeWidth={1.5}
            strokeDasharray="4 2"
            opacity={split}
          />
        ))}
        <rect x={LEFT} y={30} width={WIDTH} height={30} fill="none" stroke={C.WHITE} strokeWidth={1.5} />
      </>
    );
  },
});
