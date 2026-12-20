import { Component, type ReactNode } from "react";
import { HashRouter, Navigate, Route, Routes, useLocation } from "react-router";
import { NotFound, STANDALONE_ID } from "./common";
import { Gallery } from "./Gallery";
import { Viewer } from "./Viewer";

export function App() {
  return (
    <HashRouter>
      <RoutedErrorBoundary>
        <Routes>
          <Route path="/" element={STANDALONE_ID ? <Navigate to={`/v/${STANDALONE_ID}`} replace /> : <Gallery />} />
          <Route path="/v/:id" element={<Viewer />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </RoutedErrorBoundary>
    </HashRouter>
  );
}

/** Resets the error screen when the user navigates somewhere else. */
function RoutedErrorBoundary({ children }: { children: ReactNode }) {
  const { pathname, search } = useLocation();
  return <ErrorBoundary key={pathname + search}>{children}</ErrorBoundary>;
}

class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    if (this.state.error) {
      return (
        <div className="center-message">
          <p>Something went wrong showing this visualization.</p>
          <pre className="hint">{this.state.error.message}</pre>
          <button onClick={() => location.reload()}>Reload</button>
        </div>
      );
    }
    return this.props.children;
  }
}
