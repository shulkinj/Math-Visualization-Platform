import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import type { StudentSet } from "../../core/classApi";
import { applyAnswer, applyHints, type AnyPractice, type SetProgress } from "../../core/practice";
import { loadPractice } from "../../core/practice/registry";
import { getHome, openSet, type Problem } from "../api";
import { SetPlayer } from "../practice/SetPlayer";
import type { Outbox, Waiting } from "./outbox";
import { Saving } from "./Saving";
import { CardForm } from "./SignIn";
import { Trouble } from "./StudentApp";
import { useOutbox } from "./useOutbox";

interface Loaded {
  set: StudentSet;
  practice: AnyPractice;
  start: SetProgress;
}

/** Checks an answer the way the server will, after the same trip through JSON. */
function checkHere(practice: AnyPractice, problem: unknown, raw: unknown) {
  const response: unknown = practice.parseResponse(JSON.parse(JSON.stringify(raw)));
  if (response === null) throw new Error("The activity sent something that isn't a response");
  return practice.check(problem, response);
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

/** `#/class/a/:assignment`: works through homework, or an extra set. Every answer saves by itself. */
export default function Homework({
  student,
  outbox,
  surprises,
  onChanged,
  onOther,
  onSignedIn,
}: {
  student: string;
  outbox: Outbox;
  surprises: number;
  onChanged: () => Promise<void>;
  /** Nobody is signed in any more, or someone else is. */
  onOther: () => void;
  onSignedIn: () => void;
}) {
  const { assignment = "", kind: wanted } = useParams();
  const kind = wanted === "extra" ? "extra" : "required";
  const navigate = useNavigate();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [extra, setExtra] = useState(false);
  const [round, setRound] = useState(0);
  const { waiting, signedOut, tooLate } = useOutbox(outbox);

  const load = useCallback(async () => {
    setProblem(null);
    // What's waiting goes first, so the server's copy is as new as it can be.
    await outbox.flush();
    const reply = await openSet(assignment, kind);
    // Signing in brings them back here.
    if (!reply.ok && (reply.problem === "signed-out" || reply.problem === "not-allowed")) return onOther();
    if (!reply.ok) return setProblem(reply.problem);
    const set = reply.data;
    if (set.student !== student) return onOther();
    const practice = await loadPractice(set.activity);
    setLoaded({ set, practice, start: progressOf(set, practice, outbox.waitingFor(set.id)) });
    setRound((n) => n + 1);
  }, [assignment, kind, outbox, student, onOther]);
  useEffect(() => {
    void (async () => {
      setLoaded(null);
      await load();
    })();
    // `surprises`: the server marked something differently, so start again from what it has.
  }, [load, surprises]);

  const finish = useCallback(
    (p: SetProgress) => {
      if (p.index < p.count) return;
      void outbox.flush().then(async () => {
        const home = await getHome();
        if (home.ok) setExtra(!!home.data.assignments.find((a) => a.id === assignment)?.extra);
        await onChanged();
      });
    },
    [outbox, assignment, onChanged],
  );

  if (problem) return <Trouble problem={problem} retry={() => void load()} home />;
  if (!loaded) return <div className="center-message hint">Loading…</div>;
  const { set, practice, start } = loaded;

  const again = () => {
    if (kind === "required") return void navigate(`/class/a/${assignment}/extra`);
    setLoaded(null);
    void load();
  };
  return (
    <div className="homework">
      {signedOut && (
        <div className="class-notice" role="alert">
          <p>You've been signed out. Enter your card's code to save your work and carry on.</p>
          <CardForm
            onSignedIn={() => {
              void getHome().then((home) => {
                // A different card: leave this student's work where it is.
                if (home.ok && home.data.id !== student) {
                  void navigate("/class");
                  return onOther();
                }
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
      <SetPlayer
        key={`${set.id}:${round}`}
        id={set.activity}
        practice={practice}
        problems={set.problems}
        params={set.settings.p}
        start={start}
        note={set.note}
        back={<Link to="/class">← My homework</Link>}
        saving={<Saving outbox={outbox} />}
        onProgress={finish}
        onHint={(index, work) => outbox.add({ set: set.id, problem: index, response: null, said: null, ...work })}
        check={async (index, response, work) => {
          const checked = checkHere(practice, set.problems[index], response);
          outbox.add({ set: set.id, problem: index, response, said: checked.correct, ...work });
          return checked;
        }}
      >
        {extra && waiting === 0 && (
          <button className="primary" onClick={again}>
            New practice set
          </button>
        )}
        <Link className="button-link" to="/class">
          Back to my homework
        </Link>
      </SetPlayer>
    </div>
  );
}
