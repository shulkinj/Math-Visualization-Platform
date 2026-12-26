import { useCallback, useEffect, useMemo, useRef, useState, use, type ReactNode } from "react";
import { TallStage } from "../../components/Stage";
import { resolveParams } from "../../core/params";
import {
  isFinished,
  isOver,
  mistakesIn,
  nextProblem,
  outcomeAt,
  recordAttempt,
  startSet,
  takeHint,
  tookLongWay,
  type AnyPractice,
  type Checked,
  type Outcome,
  type PracticeProps,
  type SetProgress,
} from "../../core/practice";
import { loadVisualization } from "../../core/registry";
import type { ParamSchema, ParamValues } from "../../core/types";
import "./practice.css";

export interface SetPlayerProps {
  /** The activity's id. */
  id: string;
  practice: AnyPractice;
  problems: unknown[];
  /** The activity's settings, as a share link holds them. */
  params?: Record<string, unknown>;
  /** Decides whether an answer is right. In class mode the server does this. */
  check: (index: number, response: unknown) => Promise<Checked>;
  /** Hears about every answer and hint. */
  onProgress?: (progress: SetProgress) => void;
  /** Buttons for the end of the set. */
  children?: ReactNode;
}

const OUTCOME: Record<Outcome, string> = {
  first: "right first time",
  later: "right in the end",
  missed: "missed",
  open: "not done yet",
};
const nothing = () => {};
const always = () => true;

/** Works through a set of problems in any activity that has a practice.ts. */
export function SetPlayer({ id, practice, problems, params, check, onProgress, children }: SetPlayerProps) {
  const { meta, params: schema, Component } = use(loadVisualization(id));
  const values = useMemo(() => resolveParams(schema as ParamSchema, params), [schema, params]);
  const [progress, setProgress] = useState(() => startSet(problems.length, practice.tries));
  /** The last answer's result, and whether the activity is ready for it to be seen. */
  const [result, setResult] = useState<Checked | null>(null);
  const [shown, setShown] = useState(true);
  /** An answer that couldn't be checked, to send again. */
  const [unsent, setUnsent] = useState<{ response: unknown } | null>(null);
  const checking = useRef(false);

  useEffect(() => onProgress?.(progress), [progress, onProgress]);

  const { index, count } = progress;
  const over = !isFinished(progress) && isOver(progress, index);
  /** Right already, but the student can go back and look for a shorter way. */
  const canShorten = over && tookLongWay(progress, index);
  const closed = over && !canShorten;

  const send = async (response: unknown) => {
    // One at a time, so a double click can't use up two tries.
    if (checking.current || closed) return;
    checking.current = true;
    setUnsent(null);
    if (!canShorten) setResult(null);
    try {
      const checked = await check(index, response);
      setProgress((p) => recordAttempt(p, index, response, checked));
      // Once it's right, only a shorter way changes the verdict.
      if (!canShorten || (checked.correct && !checked.longWay)) setResult(checked);
    } catch {
      setUnsent({ response });
      setShown(true);
    } finally {
      checking.current = false;
    }
  };
  const showResult = useCallback(() => setShown(true), []);
  const next = () => {
    setProgress(nextProblem);
    setResult(null);
    setUnsent(null);
    setShown(true);
  };

  if (isFinished(progress))
    return (
      <Finished title={meta.title} progress={progress} practice={practice}>
        {children}
      </Finished>
    );

  const props: PracticeProps = {
    problem: problems[index],
    index,
    count,
    over,
    submit(response, options) {
      if (checking.current || closed) return;
      setShown(!options?.hold);
      void send(response);
    },
    showResult,
    useHint: () => setProgress(takeHint),
  };
  const seen = shown ? result : null;
  const nudge = seen?.mistake ? practice.mistakes[seen.mistake]?.student : undefined;

  return (
    <div className="set-player">
      <header className="app-header">
        <h1>{meta.title}</h1>
        <span className="spacer" />
        <span className="set-count">
          Problem {index + 1} of {count}
        </span>
        <Dots progress={progress} hideCurrent={!shown} />
      </header>
      <div className="set-body">
        <TallStage value={true}>
          <Component
            key={index}
            params={values as ParamValues<ParamSchema>}
            setParam={nothing}
            isLocked={always}
            mode="student"
            practice={props}
          />
        </TallStage>
      </div>
      <footer className="set-footer">
        <span className={`set-verdict ${seen ? (seen.correct ? "good" : "bad") : ""}`} role="status">
          {unsent
            ? "That answer couldn't be checked. Your work is still here."
            : seen &&
              (seen.longWay
                ? "Correct! There's a shorter way, too."
                : seen.correct
                  ? "Correct!"
                  : over
                    ? "Not this time."
                    : `Not yet. ${nudge ?? "Try something else."}`)}
        </span>
        {unsent && (
          <button className="primary" onClick={() => void send(unsent.response)}>
            Send it again
          </button>
        )}
        {over && shown && (
          <button className="primary" autoFocus onClick={next}>
            {index + 1 === count ? "Finish" : "Next problem"}
          </button>
        )}
      </footer>
    </div>
  );
}

function Dots({ progress, hideCurrent = false }: { progress: SetProgress; hideCurrent?: boolean }) {
  const outcomes = Array.from({ length: progress.count }, (_, i): Outcome =>
    hideCurrent && i === progress.index ? "open" : outcomeAt(progress, i),
  );
  const long = outcomes.map((o, i) => o !== "open" && tookLongWay(progress, i));
  const label = outcomes.map((o, i) => `${i + 1}: ${OUTCOME[o]}${long[i] ? ", with a shorter way to find" : ""}`);
  return (
    <span className="set-dots" role="img" aria-label={label.join(", ")}>
      {outcomes.map((o, i) => (
        <i key={i} className={`${o}${long[i] ? " long" : ""}${i === progress.index ? " now" : ""}`} />
      ))}
    </span>
  );
}

function Finished({
  title,
  progress,
  practice,
  children,
}: {
  title: string;
  progress: SetProgress;
  practice: AnyPractice;
  children?: ReactNode;
}) {
  const outcomes = Array.from({ length: progress.count }, (_, i) => outcomeAt(progress, i));
  const times = (o: Outcome) => outcomes.filter((x) => x === o).length;
  const long = outcomes.filter((_, i) => tookLongWay(progress, i)).length;
  const nudges = mistakesIn(progress).flatMap(({ mistake }) => practice.mistakes[mistake]?.student ?? []);
  return (
    <div className="center-message set-done">
      <h1>{title}: set finished</h1>
      <Dots progress={progress} />
      <p>
        {times("first")} of {progress.count} right first time
        {times("later") > 0 && `, ${times("later")} more with another try or a hint`}.
      </p>
      {long > 0 && (
        <p>
          {long === 1 ? "One of your right answers has" : `${long} of your right answers have`} a shorter way to find.
          That's the next thing to work on.
        </p>
      )}
      {nudges.length > 0 && (
        <div>
          <p className="hint">Worth remembering:</p>
          <ul>
            {nudges.slice(0, 3).map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        </div>
      )}
      <div className="row">{children}</div>
    </div>
  );
}
