import { defineThumbnail } from "../../core/defineVisualization";
import { during, lerp } from "../../core/easing";
import { C, MANIM } from "../../theme/colors";

/** Two fences go up and each side fills in. Where they overlap, the second one takes the land. */
export default defineThumbnail({
  seconds: 4,
  draw: (t) => {
    const first = during(t, 0.05, 0.25);
    const fill = during(t, 0.25, 0.42);
    const second = during(t, 0.5, 0.68);
    const take = during(t, 0.68, 0.88);
    const down = lerp(-10, 96, second);
    return (
      <>
        <g stroke={MANIM.GREY_D} strokeWidth={0.7}>
          {Array.from({ length: 11 }, (_, i) => (
            <line key={`x${i}`} x1={5 + i * 15} x2={5 + i * 15} y1={0} y2={90} />
          ))}
          {Array.from({ length: 6 }, (_, i) => (
            <line key={`y${i}`} x1={0} x2={160} y1={7.5 + i * 15} y2={7.5 + i * 15} />
          ))}
        </g>
        <polygon points="0,75 160,15 160,90 0,90" fill={C.BLUE} fillOpacity={(0.42 * fill).toFixed(3)} />
        <polygon points="104,0 160,0 160,90 86,90" fill={C.GOLD} fillOpacity={(0.8 * take).toFixed(3)} />
        <line
          x1={0}
          y1={75}
          x2={(160 * first).toFixed(2)}
          y2={(75 - 60 * first).toFixed(2)}
          stroke={C.BLUE}
          strokeWidth={2.5}
        />
        <line
          x1={106}
          y1={-10}
          x2={(106 - (down + 10) * 0.2).toFixed(2)}
          y2={down.toFixed(2)}
          stroke={C.GOLD}
          strokeWidth={2.5}
          strokeDasharray="6 4"
          opacity={second}
        />
      </>
    );
  },
});
