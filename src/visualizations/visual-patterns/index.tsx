import { MotionConfig } from "motion/react";
import { useMemo } from "react";
import { Stage, useStageSize } from "../../components/Stage";
import { defineVisualization } from "../../core/defineVisualization";
import {
  decodePattern,
  FIGURE_NUMBERS,
  inferTruth,
  PATTERNS,
  type ExampleView,
  type Figure,
  type P,
} from "../../core/patterns";
import type { VisualizationProps } from "../../core/types";
import { Make, MAX_ASK } from "./Make";
import meta from "./meta";
import { Solve } from "./Solve";
import { strings as S } from "./strings";
import "./styles.css";

const params = {
  mode: {
    type: "select",
    label: S.params.mode,
    default: "solve",
    options: ["solve", "make"],
    optionLabels: S.params.modes,
  },
  pattern: {
    type: "select",
    label: S.params.pattern,
    default: "arms",
    options: ["arms", "ring", "rectangle", "custom"],
    optionLabels: S.params.patterns,
  },
  custom: { type: "text", label: S.params.custom, default: "", hint: S.params.customHint },
  figureToAsk: { type: "number", label: S.params.figureToAsk, default: 100, min: 10, max: MAX_ASK, step: 1 },
  showWords: { type: "boolean", label: S.params.showWords, default: true },
  symbols: {
    type: "select",
    label: S.params.symbols,
    default: "on request",
    options: ["on request", "always", "hidden"],
    optionLabels: S.params.symbolOptions,
  },
  revealWhy: { type: "boolean", label: S.params.revealWhy, default: true },
} as const;

type Props = VisualizationProps<typeof params>;

interface Puzzle {
  figures: readonly Figure[];
  truth: P.Poly;
  views: readonly ExampleView[];
}

/** Null when a hand-made pattern can't be read, or has no rule to find. */
function loadPuzzle(pattern: Props["params"]["pattern"], custom: string): Puzzle | null {
  if (pattern !== "custom") {
    const { figure, truth, exampleViews } = PATTERNS[pattern];
    return { figures: FIGURE_NUMBERS.map((n) => figure(n)), truth, views: exampleViews };
  }
  const decoded = decodePattern(custom);
  const truth = decoded.ok ? inferTruth(decoded.figures) : null;
  return decoded.ok && truth ? { figures: decoded.figures, truth: truth.poly, views: [] } : null;
}

function VisualPatterns(props: Props) {
  return (
    <Stage>
      <MotionConfig reducedMotion="user">
        <Activity {...props} />
      </MotionConfig>
    </Stage>
  );
}

function Activity({ params: p, setParam, isLocked, mode: view }: Props) {
  const { height } = useStageSize();
  // Links can carry values between the steps.
  const ask = Math.round(p.figureToAsk);
  const custom = p.pattern === "custom" ? p.custom : "";
  const puzzle = useMemo(() => loadPuzzle(p.pattern, custom), [p.pattern, custom]);
  const goMake = isLocked("mode") ? undefined : () => setParam("mode", "make");
  const canUse = !(["custom", "pattern", "mode"] as const).some(isLocked);

  const screen = () => {
    if (p.mode === "make")
      return (
        <Make
          key={p.custom}
          start={p.custom}
          ask={ask}
          teacher={view === "teacher"}
          onUse={
            canUse
              ? (code) => {
                  setParam("custom", code);
                  setParam("pattern", "custom");
                  setParam("mode", "solve");
                }
              : null
          }
        />
      );
    if (!puzzle)
      return (
        <div className="vp-panel">
          <p className="vp-prompt">{S.solve.broken}</p>
          {goMake && <button onClick={goMake}>{S.solve.fix}</button>}
        </div>
      );
    return (
      <Solve
        key={`${p.pattern}:${custom}`}
        {...puzzle}
        ask={ask}
        showWords={p.showWords}
        symbols={p.symbols}
        revealWhy={p.revealWhy}
        onMake={goMake}
      />
    );
  };

  return (
    <div className="vp-root" style={{ fontSize: Math.max(15, height / 36) }}>
      {screen()}
    </div>
  );
}

export default defineVisualization({ meta, params, Component: VisualPatterns });
