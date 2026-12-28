import { MotionConfig } from "motion/react";
import { useMemo, useState, type ReactNode } from "react";
import { Walkthrough } from "../../components/puzzles";
import { Stage, useStageFont } from "../../components/Stage";
import { defineVisualization } from "../../core/defineVisualization";
import type { VisualizationProps } from "../../core/types";
import { readPuzzle, writePuzzle } from "./logic";
import meta from "./meta";
import { Distances, Gathering, OneGroup, Play } from "./Play";
import practice from "./practice";
import { PracticeGame } from "./PracticeGame";
import { NAMES, OPENING, S, SOLVED, WALK } from "./strings";
import "./styles.css";

const LEVELS = ["1", "2", "3", "4", "5"] as const;

const params = {
  level: { type: "select", label: S.params.level, default: "1", options: LEVELS, optionLabels: S.levels },
  puzzle: { type: "text", label: S.params.puzzle, default: "", hint: S.params.puzzleHint, teacherOnly: true },
} as const;

type Props = VisualizationProps<typeof params>;

function OddSumOut(props: Props) {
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
    <div className="os-root" style={{ fontSize: font }}>
      {props.practice ? <PracticeGame practice={props.practice} /> : <Learn {...props} />}
    </div>
  );
}

function Learn(props: Props) {
  const { params: p, setParam, isLocked } = props;
  const puzzle = useMemo(() => readPuzzle(p.puzzle), [p.puzzle]);
  const more = !isLocked("puzzle") && <NewPuzzle {...props} />;
  if (p.puzzle === "") return <Questions>{more}</Questions>;
  const back = !isLocked("puzzle") && (
    <button type="button" onClick={() => setParam("puzzle", "")}>
      {S.backToQuestions}
    </button>
  );
  if (!puzzle)
    return (
      <div className="os-side">
        <p>{isLocked("puzzle") ? S.locked : S.broken}</p>
        {more}
        {back}
      </div>
    );
  return (
    <Play
      key={p.puzzle}
      puzzle={puzzle}
      heading={
        <>
          <p className="os-question">{puzzle.times ? S.askTimes : S.ask}</p>
          <p>{puzzle.times ? S.lastTimes : S.lastRule}</p>
        </>
      }
    >
      {more}
      {back}
    </Play>
  );
}

/** Play with one group first, then the questions, each about what's on the board beside it. */
function Questions({ children }: { children: ReactNode }) {
  const [asking, setAsking] = useState(false);
  const [at, setAt] = useState(0);
  if (!asking)
    return (
      <OneGroup
        numbers={OPENING}
        heading={
          <>
            <p className="os-question">{S.opening}</p>
            <p>{S.openingHow}</p>
          </>
        }
      >
        <button type="button" className="primary" onClick={() => setAsking(true)}>
          {S.goOn}
        </button>
      </OneGroup>
    );
  const { group, from } = WALK[Math.min(at, WALK.length - 1)];
  return (
    <>
      {group && from !== undefined ? (
        <Distances key="distances" numbers={group} from={from} />
      ) : group ? (
        <OneGroup key="one" numbers={group} />
      ) : (
        <Gathering puzzle={SOLVED} />
      )}
      {/* Beside the board and not in it, or another board would start the questions again. */}
      <div className="os-side">
        <Walkthrough steps={WALK} onSolved={(i) => i === null && setAt(at + 1)}>
          <p>{NAMES}</p>
          {children}
        </Walkthrough>
      </div>
    </>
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
    <div className="os-new">
      {!isLocked("level") && (
        <div className="os-row" role="group" aria-label={S.level}>
          <span className="os-dim">{S.level}</span>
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

export default defineVisualization({ meta, params, Component: OddSumOut });
