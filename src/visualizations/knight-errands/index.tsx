import { MotionConfig } from "motion/react";
import { useMemo, useState, type ReactNode } from "react";
import { Walkthrough } from "../../components/puzzles";
import { Stage, useStageFont } from "../../components/Stage";
import { defineVisualization } from "../../core/defineVisualization";
import type { VisualizationProps } from "../../core/types";
import { readPuzzle, writePuzzle } from "./logic";
import meta from "./meta";
import { Play } from "./Play";
import practice from "./practice";
import { PracticeGame } from "./PracticeGame";
import { Turns } from "./Turns";
import { NAMES, OPENING, S, WALK } from "./strings";
import "./styles.css";

const LEVELS = ["1", "2", "3", "4", "5"] as const;

const params = {
  level: { type: "select", label: S.params.level, default: "1", options: LEVELS, optionLabels: S.levels },
  puzzle: { type: "text", label: S.params.puzzle, default: "", hint: S.params.puzzleHint, teacherOnly: true },
  lines: { type: "boolean", label: S.params.lines, default: false },
} as const;

type Props = VisualizationProps<typeof params>;

function KnightErrands(props: Props) {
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
    <div className="kn-root" style={{ fontSize: font }}>
      {props.practice ? <PracticeGame practice={props.practice} /> : <Learn {...props} />}
    </div>
  );
}

function Learn(props: Props) {
  const { params: p, setParam, isLocked } = props;
  const puzzle = useMemo(() => readPuzzle(p.puzzle), [p.puzzle]);
  const more = !isLocked("puzzle") && <NewPuzzle {...props} />;
  if (p.puzzle === "") return <Questions lines={p.lines}>{more}</Questions>;
  const back = !isLocked("puzzle") && (
    <button type="button" onClick={() => setParam("puzzle", "")}>
      {S.backToQuestions}
    </button>
  );
  if (!puzzle)
    return (
      <div className="kn-side">
        <p>{isLocked("puzzle") ? S.locked : S.broken}</p>
        {more}
        {back}
      </div>
    );
  return (
    <Play
      key={p.puzzle}
      puzzle={puzzle}
      lines={p.lines}
      canShowLines
      hints
      heading={
        <>
          <p className="kn-question">{S.question(puzzle.circles.length)}</p>
          <p>
            {S.rule} {puzzle.last !== undefined && S.flag}
            {puzzle.maybe && S.practice.maybe}
          </p>
        </>
      }
    >
      {more}
      {back}
    </Play>
  );
}

/** Play first, then the questions. Each has its own board, which can be played too. */
function Questions({ lines, children }: { lines: boolean; children: ReactNode }) {
  const [asking, setAsking] = useState(false);
  const [at, setAt] = useState(0);
  if (!asking)
    return (
      <Play
        puzzle={OPENING}
        lines={lines}
        heading={
          <>
            <p className="kn-question">{S.opening}</p>
            <p>{S.openingHow}</p>
          </>
        }
      >
        <button type="button" className="primary" onClick={() => setAsking(true)}>
          {S.goOn}
        </button>
      </Play>
    );
  const step = WALK[Math.min(at, WALK.length - 1)];
  return (
    // No key, or moving to another board would start the questions again.
    <Play puzzle={step.board} lines={lines || !!step.lines} lit={step.lit}>
      <Walkthrough
        steps={WALK}
        onSolved={(i) => i === null && setAt(at + 1)}
        picture={(i) => WALK[i].turns && <Turns puzzle={WALK[i].board} />}
      >
        <p>{NAMES}</p>
        {children}
      </Walkthrough>
    </Play>
  );
}

/** Makes a puzzle at the chosen level, with the same maker practice uses. */
function NewPuzzle({ params: p, setParam, isLocked }: Props) {
  const make = () => {
    const seed = Math.floor(Math.random() * 1e9);
    const [puzzle] = practice.generate({ seed, level: Number(p.level), count: 1 });
    setParam("puzzle", writePuzzle(puzzle));
  };
  return (
    <div className="kn-new">
      {!isLocked("level") && (
        <div className="kn-row" role="group" aria-label={S.level}>
          <span className="kn-dim">{S.level}</span>
          {LEVELS.map((l) => (
            <button
              key={l}
              type="button"
              className="kn-level"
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

export default defineVisualization({ meta, params, Component: KnightErrands });
