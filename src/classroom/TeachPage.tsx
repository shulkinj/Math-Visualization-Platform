import { useCallback, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { getSession, getWorkspace, signOut, type Problem } from "./api";

type State = { is: "loading" } | { is: "signed-in"; endsAt: number } | { is: "problem"; problem: Problem };

const PROBLEMS: Record<Problem, [title: string, detail: string]> = {
  "no-server": [
    "Class mode isn't available here",
    "This copy of the site has no class server. The activities all still work.",
  ],
  "not-set-up": ["Class mode isn't set up on this site yet", "The activities and games all still work."],
  offline: ["Can't reach the site", "Check your internet connection, then try again."],
  server: ["Something went wrong", "Wait a moment, then try again."],
  "signed-out": ["Teacher sign-in", "Class mode is for teachers with an account. Activities and games don't need one."],
  "not-allowed": ["This page is for teachers", "You're signed in, but not as a teacher."],
  "not-found": ["Something went wrong", "Your workspace couldn't be found."],
  "bad-request": ["Something went wrong", "Reload the page and try again."],
};

/** What went wrong on the way back from signing in. */
const SIGN_IN_PROBLEMS: Record<string, string> = {
  "not-allowed": "That account isn't on this site's list of teachers.",
  "try-again": "Signing in didn't work just now. Try again in a minute.",
};

export function TeachPage() {
  const [search] = useSearchParams();
  const [state, setState] = useState<State>({ is: "loading" });
  const [signOutFailed, setSignOutFailed] = useState(false);

  const check = useCallback(async () => {
    const session = await getSession();
    if (!session.ok) return setState({ is: "problem", problem: session.problem });
    const { role, endsAt } = session.data;
    if (role === null || endsAt === null) return setState({ is: "problem", problem: "signed-out" });
    if (role !== "teacher") return setState({ is: "problem", problem: "not-allowed" });
    setState({ is: "signed-in", endsAt });
  }, []);

  // Opening the page counts as activity. Checking again later doesn't.
  useEffect(() => {
    void (async () => {
      const session = await getSession();
      if (session.ok && session.data.role === "teacher") await getWorkspace();
      await check();
    })();
  }, [check]);

  const endsAt = state.is === "signed-in" ? state.endsAt : null;
  useEffect(() => {
    if (endsAt === null) return;
    const timer = setTimeout(() => void check(), Math.max(1000, endsAt - Date.now() + 1000));
    // A computer that was asleep may have missed the timer.
    const onShow = () => document.visibilityState === "visible" && void check();
    document.addEventListener("visibilitychange", onShow);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onShow);
    };
  }, [endsAt, check]);

  const leave = async () => {
    const reply = await signOut();
    if (!reply.ok) return setSignOutFailed(true);
    if (reply.data.next) location.assign(reply.data.next);
    else void check();
  };

  if (state.is === "loading") return <div className="center-message hint">Loading…</div>;

  if (state.is === "signed-in")
    return (
      <div className="class-page">
        <header className="app-header">
          <Link to="/">← Activities</Link>
          <h1>Your classes</h1>
          <span className="spacer" />
          <button onClick={() => void leave()}>Sign out</button>
        </header>
        <main className="class-main">
          {signOutFailed && (
            <p className="control-error" role="alert">
              Signing out didn't work. Try again, or close the whole browser.
            </p>
          )}
          <p>You're signed in as a teacher. Classes and assignments will appear here once they're built.</p>
          <p className="hint">You'll be signed out after 30 minutes of not using this page.</p>
        </main>
      </div>
    );

  const [title, detail] = PROBLEMS[state.problem];
  const signInProblem = SIGN_IN_PROBLEMS[search.get("problem") ?? ""];
  return (
    <div className="center-message">
      <h1>{title}</h1>
      {signInProblem && (
        <p className="control-error" role="alert">
          {signInProblem}
        </p>
      )}
      <p className="class-detail">{detail}</p>
      {state.problem === "signed-out" && (
        // A real page load, not a route: the login service has to step in.
        <a className="class-button" href="/auth/teacher">
          Sign in
        </a>
      )}
      {(state.problem === "offline" || state.problem === "server") && (
        <button className="primary" onClick={() => void check()}>
          Try again
        </button>
      )}
      <Link to="/">See all activities</Link>
    </div>
  );
}
