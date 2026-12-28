import { defineThumbnail } from "../../core/defineVisualization";
import { during, thereAndBack } from "../../core/easing";
import { C, MANIM } from "../../theme/colors";

const U = 12;
const at = (x: number, y: number) => [80 + x * U, 45 - y * U] as const;
/** On the line up 1, over 2, from the base. The last isn't, so it survives. */
const TARGETS = [
  { x: -2, y: -1, hit: 0.5 },
  { x: 2, y: 1, hit: 0.64 },
  { x: 4, y: 2, hit: 0.72 },
  { x: 3, y: -2, hit: null },
];

/** A rise and a run from the base, then the line through everything it hits. */
export default defineThumbnail({
  seconds: 3.5,
  draw: (t) => {
    const [bx, by] = at(-6, -3);
    const [ex, ey] = at(6, 3);
    const [rise, run, shot] = [during(t, 0.08, 0.2), during(t, 0.2, 0.35), during(t, 0.42, 0.8)];
    return (
      <>
        <g stroke={MANIM.GREY_D} strokeWidth={0.7}>
          {[-6, -4, -2, 0, 2, 4, 6].map((x) => (
            <line key={x} x1={at(x, 0)[0]} x2={at(x, 0)[0]} y1={6} y2={84} />
          ))}
          {[-3, -2, -1, 0, 1, 2, 3].map((y) => (
            <line key={y} x1={5} x2={155} y1={at(0, y)[1]} y2={at(0, y)[1]} />
          ))}
        </g>
        <line
          x1={bx}
          y1={by}
          x2={bx + (ex - bx) * shot}
          y2={by + (ey - by) * shot}
          stroke={C.YELLOW}
          strokeWidth={2.5}
        />
        <line x1={bx} x2={bx} y1={by} y2={by - U * rise} stroke={C.GREEN} strokeWidth={2} />
        <line x1={bx} x2={bx + 2 * U * run} y1={by - U} y2={by - U} stroke={C.RED} strokeWidth={2} opacity={run} />
        {TARGETS.map(({ x, y, hit }) => {
          const [cx, cy] = at(x, y);
          const done = hit === null ? 0 : during(t, hit, hit + 0.12);
          const pop = hit === null ? 0 : thereAndBack(Math.min(1, Math.max(0, (t - hit) / 0.2)));
          return (
            <g key={`${x},${y}`}>
              <circle
                cx={cx}
                cy={cy}
                r={4.5 + 4 * pop}
                fill="none"
                stroke={done > 0.5 ? C.YELLOW : C.BLUE}
                strokeWidth={1.8}
              />
              <circle cx={cx} cy={cy} r={1.8} fill={done > 0.5 ? C.YELLOW : C.BLUE} />
            </g>
          );
        })}
        <rect x={bx - 4} y={by - 4} width={8} height={8} rx={2} fill={C.WHITE} />
      </>
    );
  },
});
