import type { CSSProperties } from "react";
import { MANIM } from "../../theme/colors";

const GLYPHS = ["x", "2", "+", "−", "(", ")", "^", "x²", "3x", "="];
const TINTS = [MANIM.BLUE_C, MANIM.PURPLE_A, MANIM.TEAL_B, MANIM.GOLD_B, MANIM.MAROON_B, MANIM.GREEN_B];

/** Algebra drifting slowly behind everything, nearer glyphs faster, with a vignette. `tint` changes each round. */
export function Ambient({ tint, count = 22 }: { tint: number; count?: number }) {
  return (
    <div className="fx-ambient" aria-hidden="true" style={{ color: TINTS[tint % TINTS.length] }}>
      {Array.from({ length: count }, (_, i) => {
        // Spread out by the golden ratio, so it looks random but never clumps.
        const near = i % 3;
        const style = {
          left: `${((i * 61.8) % 100).toFixed(1)}%`,
          top: `${((i * 38.2 + 7) % 100).toFixed(1)}%`,
          fontSize: `${1.4 + near * 1.3}rem`,
          opacity: 0.07 + near * 0.035,
          animationDuration: `${46 - near * 12}s`,
          animationDelay: `${-((i * 7) % 46)}s`,
        } satisfies CSSProperties;
        return (
          <span key={i} style={style}>
            {GLYPHS[i % GLYPHS.length]}
          </span>
        );
      })}
    </div>
  );
}
