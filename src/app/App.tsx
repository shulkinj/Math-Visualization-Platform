import { Component, lazy, Suspense, type ComponentType, type ReactNode } from "react";
import { HashRouter, Navigate, Route, Routes, useLocation } from "react-router";
import { NotFound, STANDALONE_ID } from "./common";
import { Gallery } from "./Gallery";
import { Viewer } from "./Viewer";

// Classroom games need a server, so standalone exports leave them out. The build replaces the variable with
// the id, which removes these imports and everything behind them (scripts/standalone.test.ts checks).
const HostApp = import.meta.env.VITE_STANDALONE_ID ? null : lazy(() => import("./host/HostApp"));
const PlayApp = import.meta.env.VITE_STANDALONE_ID ? null : lazy(() => import("./play/PlayApp"));
// Class mode needs a server too. Nothing else on the site loads it or knows about it.
const ClassroomApp = import.meta.env.VITE_STANDALONE_ID ? null : lazy(() => import("../classroom/ClassroomApp"));
const SoloApp = import.meta.env.VITE_STANDALONE_ID ? null : lazy(() => import("./solo/SoloApp"));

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

// The math animation behind the home page. An exported activity has no home page, so it leaves this out.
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
                <Gallery />
              )
            }
          />
          <Route path="/v/:id" element={<Viewer />} />
          {HostApp && (
            <Route
              path="/host/:gameId?"
              element={
                <Suspense fallback={loading}>
                  <HostApp />
                </Suspense>
              }
            />
          )}
          {PlayApp && (
            <Route
              path="/play/:code?"
              element={
                <Suspense fallback={loading}>
                  <PlayApp />
                </Suspense>
              }
            />
          )}
          {SoloApp && (
            <Route
              path="/solo/:gameId?"
              element={
                <Suspense fallback={loading}>
                  <SoloApp />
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

/** Resets the error screen when the user navigates somewhere else. */
function RoutedErrorBoundary({ children }: { children: ReactNode }) {
  const { pathname, search } = useLocation();
  const at = pathname + search;
  // Every page starts afresh at a new address, except in class mode, which would sign in and load names again.
  const area = /^\/(class|teach)(?=\/|$)/.exec(pathname)?.[0];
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
