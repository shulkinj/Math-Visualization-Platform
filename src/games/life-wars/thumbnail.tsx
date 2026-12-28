import { defineThumbnail } from "../../core/defineVisualization";
import { during } from "../../core/easing";
import { C, MANIM } from "../../theme/colors";

const SIZE = 18;
const Cell = ({ x, y, color, grown = 1 }: { x: number; y: number; color: string; grown?: number }) => (
  <rect
    x={(8 + x * SIZE + (SIZE / 2 - 1) * (1 - grown)).toFixed(2)}
    y={(y * SIZE + 1 + (SIZE / 2 - 1) * (1 - grown)).toFixed(2)}
    width={((SIZE - 2) * grown).toFixed(2)}
    height={((SIZE - 2) * grown).toFixed(2)}
    rx={4 * grown}
    fill={color}
  />
);

/** Two colors meet, and a cell is born between them in the color with two parents. */
export default defineThumbnail({
  seconds: 3.5,
  draw: (t) => {
    const look = during(t, 0.2, 0.45);
    const born = during(t, 0.5, 0.75);
    return (
      <>
        <g stroke={MANIM.GREY_E} strokeWidth={0.8}>
          {Array.from({ length: 9 }, (_, i) => (
            <line key={`x${i}`} x1={8 + i * SIZE} x2={8 + i * SIZE} y1={0} y2={90} />
          ))}
          {Array.from({ length: 6 }, (_, i) => (
            <line key={`y${i}`} x1={8} x2={152} y1={i * SIZE} y2={i * SIZE} />
          ))}
        </g>
        <Cell x={2} y={1} color={C.BLUE} />
        <Cell x={2} y={2} color={C.BLUE} />
        <Cell x={1} y={1} color={C.BLUE} />
        <Cell x={1} y={2} color={C.BLUE} />
        <Cell x={4} y={3} color={C.GOLD} />
        <Cell x={5} y={3} color={C.GOLD} />
        <Cell x={5} y={4} color={C.GOLD} />
        <g stroke={C.WHITE} strokeWidth={1.6} strokeDasharray="3 3" opacity={(look * (1 - born)).toFixed(3)}>
          <line x1={71} y1={45} x2={53} y2={27} />
          <line x1={71} y1={45} x2={53} y2={45} />
          <line x1={71} y1={45} x2={89} y2={63} />
        </g>
        {born > 0 && <Cell x={3} y={2} color={C.BLUE} grown={born} />}
      </>
    );
  },
});
