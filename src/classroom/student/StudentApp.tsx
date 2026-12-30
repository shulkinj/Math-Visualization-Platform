import { lazy, Suspense, useCallback, useEffect, type ReactNode } from "react";
import { Link, Route, Routes } from "react-router";
import { SignOut } from "../../components/site/SignOut";
import { SignInLinks, TopBar } from "../../components/site/TopBar";
import { SiteFooter } from "../../components/SiteFooter";
import { saveMine } from "../../core/nicknamePass";
import type { Problem } from "../api";
import { Trouble } from "../Trouble";
import { useSession } from "../useSession";
import { mine } from "./mine";
import { MyWork } from "./MyWork";
import { SignIn } from "./SignIn";
import { useMineState } from "./useMineState";

const Homework = lazy(() => import("./Homework"));
const loading = <div className="center-message hint">Loading…</div>;

/** `#/class`: My work, and the homework itself. */
export function StudentApp() {
  const { state, check } = useSession("student");
  const { home, outbox, problem, surprises, sure } = useMineState();

  const signedIn = state.is === "signed-in";
  useEffect(() => {
    if (signedIn) void mine.load();
  }, [signedIn]);

  // Nobody's nickname is left for the next person.
  const signedOut = state.is === "problem" && (state.problem === "signed-out" || state.problem === "not-allowed");
  useEffect(() => {
    if (signedOut) saveMine(null);
  }, [signedOut]);

  const left = useCallback(() => {
    mine.forget();
    void check().then((signedInStill) => (signedInStill ? mine.load() : undefined));
  }, [check]);
  const cameBack = useCallback(() => {
    void check();
    void mine.load();
  }, [check]);

  const page = (inside: ReactNode) => (
    <div className="site-page class-page">
      <Bar />
      {inside}
      <SiteFooter />
    </div>
  );
  const wrong = (p: Problem, retry: () => void) =>
    page(
      <Trouble problem={p} retry={retry}>
        <Link to="/">See all activities</Link>
      </Trouble>,
    );

  // Only a real sign-out ends the page. Losing the connection in the middle of homework doesn't.
  if (state.is === "loading") return page(loading);
  const working = home !== null && outbox !== null;
  if (state.is === "problem" && !working)
    return signedOut ? page(<SignIn onSignedIn={() => void check()} />) : wrong(state.problem, () => void check());
  if (!working) return problem ? wrong(problem, () => void mine.load()) : page(loading);

  return (
    <Routes>
      <Route
        path="/a/:assignment/:kind?"
        element={
          <div className="viewer-page">
            <Bar />
            <Suspense fallback={loading}>
              <Homework student={home.id} outbox={outbox} surprises={surprises} onOther={left} onSignedIn={cameBack} />
            </Suspense>
          </div>
        }
      />
      <Route
        path="*"
        element={page(
          signedOut ? <SignIn onSignedIn={left} /> : sure ? <MyWork home={home} outbox={outbox} /> : <Again />,
        )}
      />
    </Routes>
  );
}

/** Someone may have signed in or out in another tab, so nothing is shown until that's known. */
function Again() {
  const { stale } = useMineState();
  useEffect(() => {
    if (stale) void mine.freshen();
  }, [stale]);
  return loading;
}

function Bar() {
  const { home, sure } = useMineState();
  if (!home || !sure)
    return (
      <TopBar section={null}>
        <SignInLinks />
      </TopBar>
    );
  return (
    <TopBar section="own">
      <SignOut
        role="student"
        who={{ seat: home.seat, nickname: home.nickname.approved?.name ?? null }}
        leave={mine.leave}
      />
    </TopBar>
  );
}
