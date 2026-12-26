import { MotionConfig } from "motion/react";
import { useMemo } from "react";
import { Stage, useStageFont } from "../../components/Stage";
import { defineVisualization } from "../../core/defineVisualization";
import type { VisualizationProps } from "../../core/types";
import { read, writeLine } from "./logic";
import { Make } from "./Make";
import meta from "./meta";
import { Play } from "./Play";
import { PracticeGame } from "./PracticeGame";
import { PUZZLES } from "./puzzles";
import { SpotGame } from "./SpotGame";
import { S } from "./strings";
import "./styles.css";

const params = {
  mode: {
    type: "select",
    label: S.params.mode,
    default: "play",
    options: ["play", "make"],
    optionLabels: S.params.modes,
  },
  expression: { type: "text", label: S.params.expression, default: PUZZLES[0], hint: S.params.expressionHint },
  showCount: { type: "boolean", label: S.params.showCount, default: false },
  offerAgreement: { type: "boolean", label: S.params.offerAgreement, default: true },
} as const;

type Props = VisualizationProps<typeof params>;

function HowManyAnswers(props: Props) {
  return (
    <Stage>
      <MotionConfig reducedMotion="user">
        <Activity {...props} />
      </MotionConfig>
    </Stage>
  );
}

function Activity({ params: p, setParam, isLocked, practice }: Props) {
  const font = useStageFont(32, 15);
  const puzzle = useMemo(() => read(p.expression), [p.expression]);
  if (practice?.problem.mode === "spot") return <SpotGame practice={practice} />;
  if (practice)
    return (
      <div className="hma-root practice" style={{ fontSize: font }}>
        <PracticeGame practice={practice} />
      </div>
    );

  const written = puzzle.ok ? writeLine(puzzle.line) : null;
  const at = PUZZLES.findIndex((x) => x === written);
  const making = p.mode === "make";
  const canChoose = !isLocked("expression") && (!making || !isLocked("mode"));
  const canMake = !isLocked("mode") && !isLocked("expression");
  const play = (text: string) => {
    setParam("expression", text);
    setParam("mode", "play");
  };

  return (
    <div className="hma-root" style={{ fontSize: font }}>
      {(canChoose || canMake) && (
        <nav className="hma-pills" aria-label={S.puzzles}>
          {canChoose &&
            PUZZLES.map((x, i) => (
              <button
                key={x}
                className={!making && i === at ? "active" : ""}
                aria-current={!making && i === at ? "step" : undefined}
                aria-label={S.puzzle(i + 1)}
                onClick={() => play(x)}
              >
                {i + 1}
              </button>
            ))}
          {canMake && (
            <button
              className={`wide${making ? " active" : ""}`}
              aria-current={making ? "step" : undefined}
              onClick={() => setParam("mode", "make")}
            >
              {S.makeTab}
            </button>
          )}
        </nav>
      )}
      {making ? (
        <Make from={p.expression} onPlay={canMake ? play : null} />
      ) : puzzle.ok ? (
        <Play
          key={written}
          start={puzzle.line}
          showCount={p.showCount}
          offerAgreement={p.offerAgreement}
          next={
            <>
              {canChoose && at >= 0 && at + 1 < PUZZLES.length && (
                <button onClick={() => play(PUZZLES[at + 1])}>{S.next}</button>
              )}
              {canMake && <button onClick={() => setParam("mode", "make")}>{S.makeTab}</button>}
            </>
          }
        />
      ) : (
        <p className="hma-question">{S.broken(puzzle.error)}</p>
      )}
    </div>
  );
}

export default defineVisualization({ meta, params, Component: HowManyAnswers });
