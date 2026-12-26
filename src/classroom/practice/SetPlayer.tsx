import { useCallback, useEffect, useMemo, useRef, useState, use, type ReactNode } from "react";
import { TallStage } from "../../components/Stage";
import { resolveParams } from "../../core/params";
import {
  firstOpen,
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
  /** Where the student left off, if they've been here before. */
  start?: SetProgress;
  /** Decides whether an answer is right. Homework is checked again by the server, whose answer is the one kept. */
  check: (index: number, response: unknown, work: WorkSoFar) => Promise<Checked>;
  /** Hears about each hint, with how many have been taken on that problem. */
  onHint?: (index: number, work: WorkSoFar) => void;
  /** Hears about every answer and hint. */
  onProgress?: (progress: SetProgress) => void;
  /** Whether the work is saved, shown beside the progress and at the end. */
  saving?: ReactNode;
  /** The teacher's note, above the problems. */
  note?: string;
  /** The way out, at the top left. */
  back?: ReactNode;
  /** Buttons for the end of the set. */
  children?: ReactNode;
}

/** What goes with an answer or a hint. */
export interface WorkSoFar {
  hints: number;
  /** Time on this problem since it was last opened. Only to notice someone stuck. */
  seconds: number;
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
export function SetPlayer(props: SetPlayerProps) {
  const { id, practice, problems, params, start, check, onHint, onProgress, saving, note, back, children } = props;
  const { meta, params: schema, Component } = use(loadVisualization(id));
  const values = useMemo(() => resolveParams(schema as ParamSchema, params), [schema, params]);
  const [progress, setProgress] = useState(() => {
    const s = start ?? startSet(problems.length, practice.tries);
    return { ...s, index: firstOpen(s) };
  });
  /** The last answer's result, and whether the activity is ready for it to be seen. */
  const [result, setResult] = useState<Checked | null>(null);
  const [shown, setShown] = useState(true);
  /** An answer that couldn't be checked, to send again. */
  const [unsent, setUnsent] = useState<{ response: unknown } | null>(null);
  const checking = useRef(false);
  const openedAt = useRef(0);

  useEffect(() => onProgress?.(progress), [progress, onProgress]);

  const { index, count } = progress;
  useEffect(() => {
    openedAt.current = performance.now();
  }, [index]);
  const soFar = (hints: number): WorkSoFar => ({
    hints,
    seconds: Math.min(3600, Math.round((performance.now() - openedAt.current) / 1000)),
  });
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
      const checked = await check(index, response, soFar(progress.hints[index]));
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
      <Finished title={meta.title} progress={progress} practice={practice} saving={saving}>
        {children}
      </Finished>
    );

  const given: PracticeProps = {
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
    useHint() {
      if (over) return;
      onHint?.(index, soFar(progress.hints[index] + 1));
      setProgress(takeHint);
    },
  };
  const seen = shown ? result : null;
  const nudge = seen?.mistake ? practice.mistakes[seen.mistake]?.student : undefined;

  return (
    <div className="set-player">
      <header className="app-header">
        {back}
        <h1>{meta.title}</h1>
        <span className="spacer" />
        {saving}
        <span className="set-count">
          Problem {index + 1} of {count}
        </span>
        <Dots progress={progress} hideCurrent={!shown} />
      </header>
      {note && <div className="viewer-prompt">{note}</div>}
      <div className="set-body">
        <TallStage value={true}>
          <Component
            key={index}
            params={values as ParamValues<ParamSchema>}
            setParam={nothing}
            isLocked={always}
            mode="student"
            practice={given}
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
  saving,
  children,
}: {
  title: string;
  progress: SetProgress;
  practice: AnyPractice;
  saving?: ReactNode;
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
      {saving}
      <div className="row set-buttons">{children}</div>
    </div>
  );
}
