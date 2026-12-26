import { defineThumbnail } from "../../core/defineVisualization";
import { during } from "../../core/easing";
import { C } from "../../theme/colors";

const STEP = 18;
const COLORS = [C.BLUE, C.GOLD, C.TEAL, C.PINK];

/** Dots in a staircase, circled row by row. It isn't one of the built-in patterns. */
export default defineThumbnail({
  seconds: 3.5,
  draw: (t) => (
    <>
      {COLORS.map((color, row) => {
        const y = 18 + row * STEP;
        const loop = during(t, 0.15 + row * 0.19, 0.35 + row * 0.19);
        const width = 14 + row * STEP * loop;
        return (
          <g key={color}>
            {loop > 0 && (
              <rect
                x={46}
                y={y - 7}
                width={width}
                height={14}
                rx={7}
                fill={color}
                fillOpacity={0.2}
                stroke={color}
                strokeWidth={1.5}
                opacity={Math.min(1, loop * 3)}
              />
            )}
            {Array.from({ length: row + 1 }, (_, col) => (
              <circle key={col} cx={53 + col * STEP} cy={y} r={3.8} fill="none" stroke={C.WHITE} strokeWidth={1.4} />
            ))}
          </g>
        );
      })}
    </>
  ),
});
