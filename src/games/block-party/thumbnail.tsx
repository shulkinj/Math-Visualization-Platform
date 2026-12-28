import { defineThumbnail } from "../../core/defineVisualization";
import { during, lerp } from "../../core/easing";
import { C, MANIM } from "../../theme/colors";

/** Two blocks head for the same tile, bump, and one goes on to its goal. */
export default defineThumbnail({
  seconds: 4,
  draw: (t) => {
    const bump = during(t, 0.1, 0.25) - during(t, 0.25, 0.4);
    const go = during(t, 0.55, 0.85);
    return (
      <>
        {Array.from({ length: 21 }, (_, i) => (
          <rect
            key={i}
            x={11 + (i % 7) * 20}
            y={16 + Math.floor(i / 7) * 20}
            width={18}
            height={18}
            rx={2}
            fill={MANIM.GREY_D}
          />
        ))}
        <circle cx={140} cy={65} r={7} fill="none" stroke={C.BLUE} strokeWidth={2.5} />
        <rect
          x={(12 + 24 * bump + lerp(0, 110, go)).toFixed(2)}
          y={(37 + lerp(0, 20, go)).toFixed(2)}
          width={36}
          height={16}
          rx={3}
          fill={C.BLUE}
        />
        <rect
          x={(112 - 24 * bump).toFixed(2)}
          y={(37 - lerp(0, 20, go)).toFixed(2)}
          width={36}
          height={16}
          rx={3}
          fill={C.ORANGE}
        />
      </>
    );
  },
});
