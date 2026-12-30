import { Label } from "../../components/thumbnail";
import { defineThumbnail } from "../../core/defineVisualization";
import { during, lerp } from "../../core/easing";
import { C } from "../../theme/colors";

const [CX, CY, R] = [56, 45, 36];
const ANGLES = [123, 351, 237, 43];
const at = (i: number) => {
  const a = (ANGLES[i] * Math.PI) / 180;
  return [CX + R * Math.cos(a), CY - R * Math.sin(a)] as const;
};
/** When each dot arrives, and what the regions come to. It stops at four, well before the pattern breaks. */
const DOTS = [0, 0.14, 0.32, 0.5];
const COUNTS = [1, 2, 4, 8];

/** Dots go on a circle and are joined up. The regions double each time, and a question mark waits at the end. */
export default defineThumbnail({
  seconds: 4.5,
  draw: (t) => (
    <>
      <circle cx={CX} cy={CY} r={R} fill={C.BLUE} fillOpacity={0.16} stroke={C.WHITE} strokeWidth={1.8} />
      {DOTS.flatMap((from, i) =>
        DOTS.slice(0, i).map((_, j) => {
          const [[x1, y1], [x2, y2]] = [at(i), at(j)];
          const drawn = during(t, from + 0.03, from + 0.13);
          return (
            drawn > 0 && (
              <line
                key={`${i}${j}`}
                x1={x1}
                y1={y1}
                x2={lerp(x1, x2, drawn)}
                y2={lerp(y1, y2, drawn)}
                stroke={C.BLUE}
                strokeWidth={1.6}
              />
            )
          );
        }),
      )}
      {DOTS.map((from, i) => {
        const [x, y] = at(i);
        return <circle key={i} cx={x} cy={y} r={i ? 4 * during(t, from, from + 0.06) : 4} fill={C.YELLOW} />;
      })}
      {COUNTS.map((n, i) => (
        <Label key={n} x={118} y={18 + 15 * i} size={13} opacity={i ? during(t, DOTS[i] + 0.1, DOTS[i] + 0.16) : 1}>
          {String(n)}
        </Label>
      ))}
      <Label x={118} y={81} size={17} color={C.GOLD} opacity={during(t, 0.76, 0.9)}>
        ?
      </Label>
    </>
  ),
});
