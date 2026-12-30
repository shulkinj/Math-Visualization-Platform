import { useCallback, useEffect, useState, type ReactNode } from "react";
import { SetPlayer } from "../../components/practice/SetPlayer";
import type { StudentSet } from "../../core/classApi";
import { applyAnswer, applyHints, checkHere, totalsOf, type AnyPractice, type SetProgress } from "../../core/practice";
import { loadPractice } from "../../core/practice/registry";
import { getHome, type Problem, type Reply } from "../api";
import "../classroom.css";
import { FinishedWork } from "./FinishedWork";
import { mine } from "./mine";
import type { Outbox, Waiting } from "./outbox";
import { Saving } from "./Saving";
import { CardForm } from "./SignIn";
import { useOutbox } from "./useOutbox";

interface Loaded {
  set: StudentSet;
  practice: AnyPractice;
  start: SetProgress;
  /** Finished before this page opened it. */
  finished: boolean;
}

/** Where the student is: what the server has, then anything still waiting to be sent. */
function progressOf(set: StudentSet, practice: AnyPractice, waiting: Waiting[]): SetProgress {
  let s: SetProgress = {
    count: set.problems.length,
    tries: set.tries,
    index: 0,
    hints: set.hints,
    attempts: set.attempts,
  };
  for (const w of waiting) {
    if (w.response === null) s = applyHints(s, w.problem, w.hints);
    else
      try {
        s = applyAnswer(s, w.problem, w.response, checkHere(practice, set.problems[w.problem], w.response), w.hints);
      } catch {
        // The server will refuse it too.
      }
  }
  return s;
}

/** Works through a set that saves by itself, one answer at a time: homework, or a student's own practice. */
export function SavedSet({
  student,
  outbox,
  surprises,
  open,
  back,
  trouble,
  onFinished,
  onOther,
  onSignedIn,
  children,
}: {
  student: string;
  outbox: Outbox;
  surprises: number;
  /** Gets the set from the server. A different function means a different set. */
  open: () => Promise<Reply<StudentSet>>;
  back: ReactNode;
  trouble: (problem: Problem, retry: () => void) => ReactNode;
  /** Every answer has been given, and sent if there's a connection. */
  onFinished?: () => void;
  /** Nobody is signed in any more, or someone else is. True if they've just signed in here with another card. */
  onOther: (newCard?: boolean) => void;
  onSignedIn: () => void;
  /** Buttons for the end, told whether everything is saved. */
  children: (saved: boolean) => ReactNode;
}) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [round, setRound] = useState(0);
  const { waiting, signedOut, tooLate } = useOutbox(outbox);

  const load = useCallback(async () => {
    setProblem(null);
    // What's waiting goes first, so the server's copy is as new as it can be.
    await outbox.flush();
    const reply = await open();
    // Signing in brings them back here.
    if (!reply.ok && (reply.problem === "signed-out" || reply.problem === "not-allowed")) return onOther();
    if (!reply.ok) return setProblem(reply.problem);
    const set = reply.data;
    if (set.student !== student) return onOther();
    mine.outdate();
    const practice = await loadPractice(set.activity);
    const start = progressOf(set, practice, outbox.waitingFor(set.id));
    setLoaded({ set, practice, start, finished: totalsOf(start).done === start.count });
    setRound((n) => n + 1);
  }, [open, outbox, student, onOther]);
  useEffect(() => {
    void (async () => {
      setLoaded(null);
      await load();
    })();
    // `surprises`: the server marked something differently, so start again from what it has.
  }, [load, surprises]);

  const watchEnd = useCallback(
    (p: SetProgress) => {
      if (p.index >= p.count) void outbox.flush().then(onFinished);
    },
    [outbox, onFinished],
  );

  if (problem) return trouble(problem, () => void load());
  if (!loaded) return <div className="center-message hint">Loading…</div>;
  const { set, practice, start, finished } = loaded;

  return (
    <div className="homework">
      {signedOut && (
        <div className="class-notice" role="alert">
          <p>You've been signed out. Enter your card's code to save your work and carry on.</p>
          <CardForm
            onSignedIn={() => {
              void getHome().then((home) => {
                // A different card: leave this student's work where it is.
                if (home.ok && home.data.id !== student) return onOther(true);
                onSignedIn();
                void outbox.flush();
              });
            }}
          />
        </div>
      )}
      {tooLate > 0 && (
        <div className="class-notice" role="alert">
          <p>This homework closed before your last answer, so that answer couldn't be taken.</p>
        </div>
      )}
      {finished ? (
        <FinishedWork set={set} practice={practice} progress={start} back={back}>
          {children(waiting === 0)}
        </FinishedWork>
      ) : (
        <SetPlayer
          key={`${set.id}:${round}`}
          id={set.activity}
          practice={practice}
          problems={set.problems}
          params={set.settings.p}
          start={start}
          note={set.note}
          back={back}
          saving={<Saving outbox={outbox} />}
          onProgress={watchEnd}
          onHint={(index, work) => outbox.add({ set: set.id, problem: index, response: null, said: null, ...work })}
          check={async (index, response, work) => {
            const checked = checkHere(practice, set.problems[index], response);
            outbox.add({ set: set.id, problem: index, response, said: checked.correct, ...work });
            return checked;
          }}
        >
          {children(waiting === 0)}
        </SetPlayer>
      )}
    </div>
  );
}
