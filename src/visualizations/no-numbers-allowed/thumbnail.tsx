import { defineThumbnail } from "../../core/defineVisualization";
import { during } from "../../core/easing";
import { C } from "../../theme/colors";

const [A, B] = [
  [62, 47],
  [98, 47],
];
const R = 36;

/** A segment, then the compass goes round one end of it. What to do next is left to wonder about. */
export default defineThumbnail({
  seconds: 4,
  draw: (t) => {
    // It stops partway, so the resting picture isn't the answer.
    const turned = 0.62 * during(t, 0.2, 0.85);
    const turn = turned * 2 * Math.PI;
    const pencil = [A[0] + R * Math.cos(turn), A[1] - R * Math.sin(turn)];
    // Both legs stay the same length as it turns.
    const lean = turn + 0.9;
    const hinge = [A[0] + 29 * Math.cos(lean), A[1] - 29 * Math.sin(lean)];
    return (
      <>
        <line x1={A[0]} y1={A[1]} x2={B[0]} y2={B[1]} stroke={C.WHITE} strokeWidth={2.4} strokeLinecap="round" />
        <circle
          cx={A[0]}
          cy={A[1]}
          r={R}
          fill="none"
          stroke={C.BLUE}
          strokeWidth={2}
          pathLength={1}
          strokeDasharray={`${turned} 2`}
          opacity={turned > 0 ? 1 : 0}
          transform={`matrix(1 0 0 -1 0 ${2 * A[1]})`}
        />
        <path
          d={`M${A[0]} ${A[1]}L${hinge[0]} ${hinge[1]}L${pencil[0]} ${pencil[1]}`}
          fill="none"
          stroke={C.YELLOW}
          strokeWidth={2.4}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        <circle cx={hinge[0]} cy={hinge[1]} r={2.8} fill={C.YELLOW} />
        {[A, B].map(([x, y]) => (
          <circle key={x} cx={x} cy={y} r={2.8} fill={C.WHITE} />
        ))}
      </>
    );
  },
});
