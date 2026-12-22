import { useState, type ReactNode } from "react";
import { completionCode } from "../../core/numberline";
import { Boss } from "./Boss";
import { ClaimsGame } from "./ClaimsGame";
import { MysteryGame } from "./MysteryGame";
import { StreakGame } from "./PredictGame";
import { RuleQuestion } from "./RuleQuestion";
import { S } from "./strings";
import { Status, type Common } from "./ui";

const LEVELS = [1, 2, 3, 4, 5];

/** Five levels, opening one at a time. Progress lives here only, so it resets on reload. */
export function Quest({
  level: levelParam,
  setLevelParam,
  levelLocked,
  freeNav,
  goal,
  common,
  teacher,
}: {
  level: number;
  setLevelParam: (level: number) => void;
  levelLocked: boolean;
  freeNav: boolean;
  goal: number;
  common: Common;
  teacher: boolean;
}) {
  // The level is also kept here, so students can still move on when the param is locked.
  const [level, setLevel] = useState(levelParam);
  const [seen, setSeen] = useState(levelParam);
  if (levelParam !== seen) {
    setSeen(levelParam);
    setLevel(levelParam);
  }
  /** A link that starts at level 3 opens levels 1 to 3. */
  const [entry] = useState(teacher ? 1 : levelParam);
  const [cleared, setCleared] = useState<number[]>([]);
  const [finished, setFinished] = useState(false);
  const [run, setRun] = useState(0);

  const open = (l: number) => freeNav || l <= entry || cleared.includes(l) || cleared.includes(l - 1);
  // Teachers can look at any level with the slider; students get the furthest one they've opened.
  const shown = teacher || open(level) ? level : Math.max(...LEVELS.filter((l) => l <= level && open(l)));

  const go = (l: number) => {
    setLevel(l);
    setLevelParam(l);
    setFinished(false);
    setRun(run + 1);
  };
  const win = () => {
    setCleared((c) => [...c.filter((l) => l !== shown), shown]);
    setFinished(true);
  };
  // Moving the slider away from a finished level starts the new one.
  const [finishedLevel, setFinishedLevel] = useState(shown);
  if (finishedLevel !== shown) {
    setFinishedLevel(shown);
    setFinished(false);
  }

  return (
    <>
      <div className="fq-top">
        {!levelLocked && (
          <div className="fq-pills" role="group" aria-label={S.params.level}>
            {LEVELS.map((l) => (
              <button
                key={l}
                className={`${l === shown ? "active" : ""}${cleared.includes(l) ? " cleared" : ""}`}
                aria-current={l === shown ? "step" : undefined}
                aria-label={`${S.quest.level(l)}: ${S.quest.levels[l - 1]}`}
                title={open(l) ? S.quest.levels[l - 1] : S.quest.locked(l)}
                disabled={!open(l) && l !== shown}
                onClick={() => go(l)}
              >
                {l}
              </button>
            ))}
          </div>
        )}
        <span>
          <strong>
            {S.quest.level(shown)}: {S.quest.levels[shown - 1]}
          </strong>{" "}
          <span className="fq-dim">{S.quest.goals(goal)[shown - 1]}</span>
        </span>
      </div>
      {finished ? (
        <LevelDone level={shown} seed={common.seed} onNext={() => go(shown + 1)} onReplay={() => go(shown)} />
      ) : (
        <Level key={`${shown}:${run}:${common.seed}`} level={shown} goal={goal} common={common} onWin={win} />
      )}
      {teacher && (
        <p className="fq-dim fq-teacher">
          {S.quest.teacherCode(common.seed)} <b>{completionCode(common.seed)}</b>
        </p>
      )}
    </>
  );
}

function Level({ level, goal, common, onWin }: { level: number; goal: number; common: Common; onWin: () => void }) {
  /** Levels 2 and 4 have two parts. */
  const [part, setPart] = useState(1);
  const second = () => setPart(2);
  const scenes: Record<number, () => ReactNode> = {
    1: () => <StreakGame kind="positive" goal={goal} common={common} onWin={onWin} />,
    2: () =>
      part === 1 ? (
        <StreakGame kind="mixed" goal={goal} common={common} onWin={second} />
      ) : (
        <RuleQuestion seed={common.seed} onWin={onWin} />
      ),
    3: () => <ClaimsGame ids={["multiply-zero", "multiply-bigger"]} common={common} onWin={onWin} />,
    4: () =>
      part === 1 ? (
        <MysteryGame seed={common.seed} limit={3} onWin={second} />
      ) : (
        <ClaimsGame ids={["add-negative"]} common={common} onWin={onWin} />
      ),
    5: () => <Boss common={common} onWin={onWin} />,
  };
  return scenes[level]();
}

function LevelDone({
  level,
  seed,
  onNext,
  onReplay,
}: {
  level: number;
  seed: number;
  onNext: () => void;
  onReplay: () => void;
}) {
  const last = level === 5;
  return (
    <div className="fq-done">
      <Status tone="good">
        <span className="fq-done-title">{last ? S.quest.finished : S.quest.complete(level)}</span>
        <span>{S.quest.learned[level - 1]}</span>
        {last && (
          <>
            <span>{S.quest.codeIs}</span>
            <span className="fq-code">{completionCode(seed)}</span>
          </>
        )}
      </Status>
      <div className="fq-buttons">
        {!last && (
          <button className="primary" autoFocus onClick={onNext}>
            {S.quest.nextLevel}
          </button>
        )}
        <button onClick={onReplay}>{S.quest.replay}</button>
      </div>
    </div>
  );
}
