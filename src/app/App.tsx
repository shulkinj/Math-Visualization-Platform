import { Component, lazy, Suspense, type ComponentType, type ReactNode } from "react";
import { HashRouter, Navigate, Route, Routes, useLocation, useParams } from "react-router";
import { REPORTS } from "../core/classMode";
import { NotFound, STANDALONE_ID } from "./common";
import { LearnPage, PracticePage } from "./Gallery";
import { Viewer } from "./Viewer";

// Classroom games need a server, so standalone exports leave them out. The build replaces the variable with
// the id, which removes these imports and everything behind them (scripts/standalone.test.ts checks).
const HostApp = import.meta.env.VITE_STANDALONE_ID ? null : lazy(() => import("./host/HostApp"));
const PlayApp = import.meta.env.VITE_STANDALONE_ID ? null : lazy(() => import("./play/PlayApp"));
const PlayPage = import.meta.env.VITE_STANDALONE_ID ? null : lazy(() => import("./play/PlayPage"));
// Class mode needs a server too. Nothing else on the site loads it or knows about it.
const ClassroomApp = import.meta.env.VITE_STANDALONE_ID ? null : lazy(() => import("../classroom/ClassroomApp"));

// The rest of the site around the activities. A standalone file has only its one activity.
const PracticeSet = import.meta.env.VITE_STANDALONE_ID ? null : lazy(() => import("./practice/PracticeSet"));
const PrivacyPage = import.meta.env.VITE_STANDALONE_ID ? null : lazy(() => import("./PrivacyPage"));
const ReportPage = import.meta.env.VITE_STANDALONE_ID ? null : lazy(() => import("./report/ReportPage"));

// Pages for trying out a game's animations on their own. Development only: the build drops them.
const labs: Record<string, () => Promise<{ default: ComponentType }>> = import.meta.env.DEV
  ? import.meta.glob<{ default: ComponentType }>("../games/*/FxLab.tsx")
  : {};
const labRoutes = Object.entries(labs).map(([path, load]) => ({ id: path.split("/").at(-2)!, Lab: lazy(load) }));

// For trying practice sets without accounts. Development only, like the labs above.
const PracticeLab = import.meta.env.DEV ? lazy(() => import("../classroom/practice/PracticeLab")) : null;

// For trying out the 3D engine. In development, and in the one file that `npm run export -- engine3d-lab` makes.
const LAB_3D = "engine3d-lab";
const Engine3DLab =
  import.meta.env.DEV || import.meta.env.VITE_STANDALONE_ID === "engine3d-lab" || import.meta.env.VITE_ENGINE3D_LAB
    ? lazy(() => import("./engine3d/Engine3DLab"))
    : null;

// The math animation behind Learn, Practice and Play. An exported activity has none of them, so it leaves this out.
const Sky = !import.meta.env.VITE_STANDALONE_ID ? lazy(() => import("./sky/Sky")) : null;

const loading = <div className="center-message hint">Loading…</div>;

export function App() {
  return (
    <HashRouter>
      <RoutedErrorBoundary>
        <Routes>
          <Route
            path="/"
            element={
              STANDALONE_ID ? (
                <Navigate to={STANDALONE_ID === LAB_3D ? `/${LAB_3D}` : `/v/${STANDALONE_ID}`} replace />
              ) : (
                <LearnPage />
              )
            }
          />
          {!STANDALONE_ID && <Route path="/practice" element={<PracticePage />} />}
          <Route path="/v/:id" element={<Viewer />} />
          {/* Each game has one page. The other two addresses are older links, and open it with its switch set. */}
          {HostApp &&
            (
              [
                ["/game/:gameId", undefined],
                ["/host/:gameId?", "class"],
                ["/solo/:gameId?", "alone"],
              ] as const
            ).map(([path, way]) => (
              <Route
                key={path}
                path={path}
                element={
                  <Suspense fallback={loading}>
                    <HostApp way={way} />
                  </Suspense>
                }
              />
            ))}
          {PracticeSet && (
            <Route
              path="/practice/:id"
              element={
                <Suspense fallback={loading}>
                  <PracticeSet />
                </Suspense>
              }
            />
          )}
          {PrivacyPage && (
            <Route
              path="/privacy"
              element={
                <Suspense fallback={loading}>
                  <PrivacyPage />
                </Suspense>
              }
            />
          )}
          {ReportPage && REPORTS && (
            <Route
              path="/report"
              element={
                <Suspense fallback={loading}>
                  <ReportPage />
                </Suspense>
              }
            />
          )}
          {PlayApp && PlayPage && (
            <Route
              path="/play/:code?"
              element={
                <Suspense fallback={loading}>
                  <PlayOrPage page={<PlayPage />} app={<PlayApp />} />
                </Suspense>
              }
            />
          )}
          {ClassroomApp &&
            ["/class/*", "/teach/*"].map((path) => (
              <Route
                key={path}
                path={path}
                element={
                  <Suspense fallback={loading}>
                    <ClassroomApp />
                  </Suspense>
                }
              />
            ))}
          {labRoutes.map(({ id, Lab }) => (
            <Route
              key={id}
              path={`/games/${id}/fx-lab`}
              element={
                <Suspense fallback={loading}>
                  <Lab />
                </Suspense>
              }
            />
          ))}
          {PracticeLab && (
            <Route
              path="/dev/practice/:id?"
              element={
                <Suspense fallback={loading}>
                  <PracticeLab />
                </Suspense>
              }
            />
          )}
          {Engine3DLab && (
            <Route
              path={`/${LAB_3D}`}
              element={
                <Suspense fallback={loading}>
                  <Engine3DLab />
                </Suspense>
              }
            />
          )}
          <Route path="*" element={<NotFound />} />
        </Routes>
      </RoutedErrorBoundary>
      {Sky && (
        <Suspense fallback={null}>
          <Sky />
        </Suspense>
      )}
    </HashRouter>
  );
}

/** `#/play` lists the games. With a code, it's a student's place in one. */
function PlayOrPage({ page, app }: { page: ReactNode; app: ReactNode }) {
  return useParams().code ? app : page;
}

/** Resets the error screen when the user navigates somewhere else. */
function RoutedErrorBoundary({ children }: { children: ReactNode }) {
  const { pathname, search } = useLocation();
  const at = pathname + search;
  // Every page starts afresh at a new address, except in class mode, which would sign in and load names again, and
  // while choosing a practice set, which keeps the choices in its address.
  const area = /^\/((class|teach)(?=\/|$)|practice\/.+)/.exec(pathname)?.[0];
  return (
    <ErrorBoundary key={area ?? at} at={at}>
      {children}
    </ErrorBoundary>
  );
}

class ErrorBoundary extends Component<{ at: string; children: ReactNode }, { error: Error | null; at: string }> {
  state = { error: null as Error | null, at: this.props.at };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  static getDerivedStateFromProps({ at }: { at: string }, state: { at: string }) {
    return at === state.at ? null : { at, error: null };
  }
  render() {
    if (this.state.error) {
      return (
        <div className="center-message">
          <p>Something went wrong showing this page.</p>
          <pre className="hint">{this.state.error.message}</pre>
          <button onClick={() => location.reload()}>Reload</button>
        </div>
      );
    }
    return this.props.children;
  }
}
