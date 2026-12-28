import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { Link, Route, Routes } from "react-router";
import { SiteFooter } from "../../components/SiteFooter";
import type { StudentAssignment, StudentHome } from "../../core/classApi";
import { saveMine } from "../../core/nicknamePass";
import { getHome, sendDeeds, signOut, type Problem } from "../api";
import { tellOtherTabs, useSession } from "../useSession";
import { plural, PROBLEMS, showTime } from "../words";
import { Outbox } from "./outbox";
import { Nickname } from "./Nickname";
import { SignIn } from "./SignIn";
import { Saving } from "./Saving";
import { useOutbox } from "./useOutbox";

const Homework = lazy(() => import("./Homework"));
const loading = <div className="center-message hint">Loading…</div>;

/** `#/class`: a student's homework. */
export function StudentApp() {
  const { state, check } = useSession("student");
  const [home, setHome] = useState<StudentHome | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  /** Goes up when the server's answer to something differs from what the page said. */
  const [surprises, setSurprises] = useState(0);

  const load = useCallback(async () => {
    const reply = await getHome();
    if (!reply.ok) return setProblem(reply.problem);
    setProblem(null);
    setHome(reply.data);
    // For games in this browser, which never ask who is signed in.
    saveMine(reply.data.nickname.approved);
  }, []);

  const signedIn = state.is === "signed-in";
  useEffect(() => {
    void (async () => {
      if (signedIn) await load();
    })();
  }, [signedIn, load]);

  // Nobody's nickname is left for the next person.
  const signedOut = state.is === "problem" && (state.problem === "signed-out" || state.problem === "not-allowed");
  useEffect(() => {
    if (signedOut) saveMine(null);
  }, [signedOut]);

  const id = home?.id ?? null;
  const outbox = useMemo(
    () =>
      id === null
        ? null
        : new Outbox(id, {
            storage: localStorage,
            send: sendDeeds,
            stillMe: async () => {
              const now = await getHome();
              return now.ok && now.data.id === id;
            },
            now: Date.now,
            later: (run, ms) => setTimeout(run, ms),
            onSurprise: () => setSurprises((n) => n + 1),
          }),
    [id],
  );
  useEffect(() => {
    if (!outbox) return;
    outbox.open();
    const flush = () => void outbox.flush();
    // Anything left from last time goes now, and the list is then out of date.
    void outbox.flush().then(load);
    window.addEventListener("online", flush);
    return () => {
      outbox.close();
      window.removeEventListener("online", flush);
    };
  }, [outbox, load]);

  const left = useCallback(() => {
    setHome(null);
    void check().then((signedInStill) => (signedInStill ? load() : undefined));
  }, [check, load]);

  // Only a real sign-out ends the page. Losing the connection in the middle of homework doesn't.
  if (state.is === "loading") return loading;
  const working = home !== null && outbox !== null;
  if (state.is === "problem" && !working) {
    if (signedOut) return <SignIn onSignedIn={() => void check()} />;
    return <Trouble problem={state.problem} retry={() => void check()} />;
  }
  if (!working) return problem ? <Trouble problem={problem} retry={() => void load()} /> : loading;

  return (
    <Routes>
      <Route
        path="/a/:assignment/:kind?"
        element={
          <Suspense fallback={loading}>
            <Homework
              student={home.id}
              outbox={outbox}
              surprises={surprises}
              onChanged={load}
              onOther={left}
              onSignedIn={() => void check()}
            />
          </Suspense>
        }
      />
      <Route
        path="*"
        element={
          signedOut ? <SignIn onSignedIn={left} /> : <Home home={home} outbox={outbox} onLeft={left} reload={load} />
        }
      />
    </Routes>
  );
}

export function Trouble({ problem, retry, home = false }: { problem: Problem; retry?: () => void; home?: boolean }) {
  const [title, detail] = PROBLEMS[problem];
  return (
    <div className="center-message">
      <h1>{title}</h1>
      <p className="class-detail">{detail}</p>
      {retry && ["offline", "server", "slow-down"].includes(problem) && (
        <button className="primary" onClick={retry}>
          Try again
        </button>
      )}
      {home ? <Link to="/class">Back to my homework</Link> : <Link to="/">See all activities</Link>}
    </div>
  );
}

function Home({
  home,
  outbox,
  onLeft,
  reload,
}: {
  home: StudentHome;
  outbox: Outbox;
  onLeft: () => void;
  reload: () => Promise<void>;
}) {
  const { waiting } = useOutbox(outbox);
  const [asking, setAsking] = useState(false);
  const [problem, setProblem] = useState(false);
  // Once waiting answers are saved, the list has changed.
  useEffect(() => {
    void (async () => reload())();
  }, [reload, waiting]);

  const leave = async () => {
    const reply = await signOut();
    if (!reply.ok) return setProblem(true);
    outbox.close();
    tellOtherTabs();
    onLeft();
  };

  const finished = (a: StudentAssignment) => ["done", "late", "excused"].includes(a.status) || a.closed;
  const [todo, done] = [home.assignments.filter((a) => !finished(a)), home.assignments.filter(finished).reverse()];
  return (
    <div className="class-page">
      <header className="app-header">
        <h1>{home.classLabel}</h1>
        <span className="spacer" />
        <Saving outbox={outbox} quiet />
        <span>
          You're{" "}
          {home.nickname.approved ? (
            <>
              <b>{home.nickname.approved.name}</b>, Seat {home.seat}
            </>
          ) : (
            <b>Seat {home.seat}</b>
          )}
        </span>
        <button onClick={() => (waiting ? setAsking(true) : void leave())}>Not you? Sign out</button>
      </header>
      <main className="class-main">
        {asking && (
          <div className="class-notice" role="alertdialog" aria-label="Unsaved work">
            <p>
              {plural(waiting, "answer")} {waiting === 1 ? "isn't" : "aren't"} saved yet. If you sign out,{" "}
              {waiting === 1 ? "it" : "they"} will wait on this computer until you sign in here again.
            </p>
            <div className="row">
              <button className="primary" autoFocus onClick={() => setAsking(false)}>
                Stay signed in
              </button>
              <button onClick={() => void leave()}>Sign out anyway</button>
            </div>
          </div>
        )}
        {problem && (
          <p className="control-error" role="alert">
            Signing out didn't work. Try again, or close the whole browser.
          </p>
        )}
        <h2>To do</h2>
        {todo.length ? (
          <List items={todo} now={home.now} />
        ) : (
          <p className="hint">Nothing due. You're all caught up.</p>
        )}
        {done.length > 0 && (
          <>
            <h2>Finished</h2>
            <List items={done} now={home.now} />
          </>
        )}
        <Nickname nickname={home.nickname} reload={reload} />
      </main>
      <SiteFooter />
    </div>
  );
}

function List({ items, now }: { items: StudentAssignment[]; now: number }) {
  return (
    <ul className="homework-list">
      {items.map((a) => (
        <li key={a.id}>
          <div>
            <h3>{a.title}</h3>
            <p className="hint">{line(a, now)}</p>
            {a.extra && <p className="hint">{extraLine(a.extra)}</p>}
          </div>
          <span className="spacer" />
          {button(a)}
        </li>
      ))}
    </ul>
  );
}

function line(a: StudentAssignment, now: number): string {
  const due = `due ${showTime(a.dueAt)}`;
  const progress = a.done ? `${a.done} of ${a.count} problems done` : plural(a.count, "problem");
  if (a.status === "excused") return "Excused. You don't need to do this one.";
  if (a.status === "done") return "Done";
  if (a.status === "late") return "Done, after the due date";
  if (a.closed) return `Closed ${showTime(a.dueAt)}, with ${a.done} of ${a.count} problems done`;
  return now > a.dueAt ? `${progress}. It was ${due}, but you can still do it` : `${progress}, ${due}`;
}
const extraLine = (e: NonNullable<StudentAssignment["extra"]>) =>
  `Extra credit: ${e.counted} of ${plural(e.cap, "set")} earned. A set counts when at least ${e.accuracy}% are right first time.`;

function button(a: StudentAssignment) {
  if (a.status === "excused") return null;
  if (a.status === "done" || a.status === "late")
    return a.extra && !a.closed ? (
      <Link className="button-link" to={`/class/a/${a.id}/extra`}>
        {a.extra.underway ? "Carry on with extra practice" : "New practice set"}
      </Link>
    ) : null;
  return a.closed ? null : (
    <Link className="button-link" to={`/class/a/${a.id}`}>
      {a.done ? "Carry on" : "Start"}
    </Link>
  );
}
