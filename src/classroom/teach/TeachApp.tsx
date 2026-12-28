import { useCallback, useEffect, useState } from "react";
import { Link, Outlet, Route, Routes, useSearchParams } from "react-router";
import { HomeLink } from "../../components/HomeLink";
import { SiteFooter } from "../../components/SiteFooter";
import type { Workspace } from "../../core/classApi";
import { saveApproved } from "../../core/nicknamePass";
import { getWorkspace, signOut, type Problem } from "../api";
import { RosterContext, useRosterStore } from "../roster/useRoster";
import { tellOtherTabs, useSession } from "../useSession";
import { PROBLEMS } from "../words";
import { AssignPage, EditPage } from "./AssignPage";
import { ClassPage } from "./ClassPage";
import { ClassesPage } from "./ClassesPage";
import type { TeachContext } from "./hooks";
import { WorkPage } from "./WorkPage";

/** What went wrong on the way back from signing in. */
const SIGN_IN_PROBLEMS: Record<string, string> = {
  "not-allowed": "That account isn't on this site's list of teachers.",
  "try-again": "Signing in didn't work just now. Try again in a minute.",
};

/** `#/teach`: everything for the teacher. Names are on the page only while someone is signed in. */
export function TeachApp() {
  const [search] = useSearchParams();
  const { roster, show, hide } = useRosterStore();
  const { state, check } = useSession("teacher", hide);
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [signOutFailed, setSignOutFailed] = useState(false);

  const signedIn = state.is === "signed-in";
  const reload = useCallback(async () => {
    const reply = await getWorkspace();
    if (!reply.ok) {
      setProblem(reply.problem);
      if (reply.problem === "signed-out") await check();
      return;
    }
    setProblem(null);
    setWorkspace(reply.data);
    // For games opened in this browser, which never ask who is signed in.
    saveApproved(reply.data.nicknames);
  }, [check]);
  useEffect(() => {
    void (async () => {
      if (signedIn) await reload();
      else setWorkspace(null);
    })();
  }, [signedIn, reload]);
  // Also after `hide`, when it turns out they're still signed in after all.
  useEffect(() => {
    if (signedIn && workspace) void show(workspace.id, workspace.classes);
  }, [signedIn, workspace, state, show]);

  const failed = useCallback(
    (p: Problem) => {
      if (p === "signed-out" || p === "not-allowed") void check();
    },
    [check],
  );

  const leave = async () => {
    const reply = await signOut();
    if (!reply.ok) return setSignOutFailed(true);
    hide();
    tellOtherTabs();
    if (reply.data.next) location.assign(reply.data.next);
    else void check();
  };

  if (state.is === "loading") return <div className="center-message hint">Loading…</div>;
  if (state.is === "problem") {
    const known = SIGN_IN_PROBLEMS[search.get("problem") ?? ""];
    const [title, detail] =
      state.problem === "signed-out"
        ? ["Teacher sign-in", "Class mode is for teachers with an account. Activities and games don't need one."]
        : state.problem === "not-allowed"
          ? ["This page is for teachers", "You're signed in, but not as a teacher."]
          : PROBLEMS[state.problem];
    return (
      <div className="center-message">
        <h1>{title}</h1>
        {known && (
          <p className="control-error" role="alert">
            {known}
          </p>
        )}
        <p className="class-detail">{detail}</p>
        {(state.problem === "signed-out" || state.problem === "not-allowed") && (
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
        <SiteFooter />
      </div>
    );
  }
  if (!workspace)
    return problem ? (
      <div className="center-message">
        <h1>{PROBLEMS[problem][0]}</h1>
        <p className="class-detail">{PROBLEMS[problem][1]}</p>
        <button className="primary" onClick={() => void reload()}>
          Try again
        </button>
      </div>
    ) : (
      <div className="center-message hint">Loading…</div>
    );

  return (
    <RosterContext value={roster}>
      <div className="class-page">
        <header className="app-header no-print">
          <HomeLink />
          <Link to="/teach">Your classes</Link>
          <span className="spacer" />
          <button onClick={() => void leave()}>Sign out</button>
        </header>
        <main className="class-main">
          {signOutFailed && (
            <p className="control-error" role="alert">
              Signing out didn't work. Try again, or close the whole browser.
            </p>
          )}
          <Routes>
            <Route element={<Outlet context={{ workspace, reload, failed } satisfies TeachContext} />}>
              <Route path="/" element={<ClassesPage />} />
              <Route path="/assign" element={<AssignPage />} />
              <Route path="/class/:id" element={<ClassPage />} />
              <Route path="/class/:id/edit/:assignment" element={<EditPage />} />
              <Route path="/class/:id/work/:assignment/:seat" element={<WorkPage />} />
              <Route path="*" element={<p>That page doesn't exist.</p>} />
            </Route>
          </Routes>
        </main>
        <SiteFooter />
      </div>
    </RosterContext>
  );
}
