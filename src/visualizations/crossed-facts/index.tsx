import { MotionConfig } from "motion/react";
import { useMemo, useState, type ReactNode } from "react";
import { Walkthrough } from "../../components/puzzles";
import { Stage, useStageFont } from "../../components/Stage";
import { defineVisualization } from "../../core/defineVisualization";
import type { VisualizationProps } from "../../core/types";
import { readPuzzle, writePuzzle } from "./logic";
import meta from "./meta";
import { Split } from "./Bars";
import { Facts } from "./Facts";
import { Play, Try } from "./Play";
import practice from "./practice";
import { PracticeGame } from "./PracticeGame";
import { COVERED, NAMES, OPENING, S, WALK } from "./strings";
import "./styles.css";

const LEVELS = ["1", "2", "3", "4", "5"] as const;

const params = {
  level: { type: "select", label: S.params.level, default: "1", options: LEVELS, optionLabels: S.levels },
  puzzle: { type: "text", label: S.params.puzzle, default: "", hint: S.params.puzzleHint, teacherOnly: true },
} as const;

type Props = VisualizationProps<typeof params>;

function CrossedFacts(props: Props) {
  return (
    <Stage>
      <MotionConfig reducedMotion="user">
        <Activity {...props} />
      </MotionConfig>
    </Stage>
  );
}

function Activity(props: Props) {
  const font = useStageFont(34, 15);
  return (
    <div className="cf-root" style={{ fontSize: font }}>
      {props.practice ? <PracticeGame practice={props.practice} /> : <Learn {...props} />}
    </div>
  );
}

function Learn(props: Props) {
  const { params: p, setParam, isLocked } = props;
  const grid = useMemo(() => readPuzzle(p.puzzle), [p.puzzle]);
  const more = !isLocked("puzzle") && <NewPuzzle {...props} />;
  if (p.puzzle === "") return <Questions>{more}</Questions>;
  const back = !isLocked("puzzle") && (
    <button type="button" onClick={() => setParam("puzzle", "")}>
      {S.backToQuestions}
    </button>
  );
  if (!grid)
    return (
      <div className="cf-side">
        <p>{isLocked("puzzle") ? S.locked : S.broken}</p>
        {more}
        {back}
      </div>
    );
  return (
    <Play
      key={p.puzzle}
      grid={grid}
      heading={
        <>
          <p className="cf-question">{S.ask}</p>
          <p>{S.rule}</p>
        </>
      }
    >
      {more}
      {back}
    </Play>
  );
}

/** Three lengths to play with first, then the questions, each with something beside it. */
function Questions({ children }: { children: ReactNode }) {
  const [asking, setAsking] = useState(false);
  const [at, setAt] = useState(0);
  /** The question that has just been answered, so what was covered can be seen. */
  const [solved, setSolved] = useState(false);
  const step = Math.min(at, WALK.length - 1);
  const { cover, puzzle, start } = WALK[step];
  return (
    <>
      {!asking && (
        <div className="cf-ask">
          <p className="cf-question">{S.opening}</p>
          <p>{S.openingHow}</p>
        </div>
      )}
      {puzzle ? (
        <Try key={step} grid={puzzle} start={start} />
      ) : cover ? (
        <div className="cf-board one">
          <Split lengths={COVERED} cover={solved ? undefined : cover} />
        </div>
      ) : (
        <Facts lengths={OPENING} />
      )}
      <div className="cf-side">
        {asking ? (
          <Walkthrough
            steps={WALK}
            onSolved={(i) => {
              setSolved(i !== null);
              if (i === null) setAt(at + 1);
            }}
          >
            <p>{NAMES}</p>
            {children}
          </Walkthrough>
        ) : (
          <button type="button" className="primary" onClick={() => setAsking(true)}>
            {S.goOn}
          </button>
        )}
      </div>
    </>
  );
}

/** Makes a puzzle at the chosen level, with the same maker practice uses. */
function NewPuzzle({ params: p, setParam, isLocked }: Props) {
  const make = () => {
    const seed = Math.floor(Math.random() * 1e9);
    const [grid] = practice.generate({ seed, level: Number(p.level), count: 1 });
    setParam("puzzle", writePuzzle(grid));
  };
  return (
    <div className="cf-new">
      {!isLocked("level") && (
        <div className="cf-row" role="group" aria-label={S.level}>
          <span className="cf-dim">{S.level}</span>
          {LEVELS.map((l) => (
            <button
              key={l}
              type="button"
              aria-pressed={l === p.level}
              aria-label={S.levels[l]}
              title={S.levels[l]}
              onClick={() => setParam("level", l)}
            >
              {l}
            </button>
          ))}
        </div>
      )}
      <button type="button" className="primary" onClick={make}>
        {S.newPuzzle}
      </button>
    </div>
  );
}

export default defineVisualization({ meta, params, Component: CrossedFacts });
