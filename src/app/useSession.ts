import { useEffect, useReducer, useSyncExternalStore } from "react";

interface Watchable {
  subscribe(fn: () => void): () => void;
  getVersion(): number;
}

/** Redraw whenever a host or player session changes. */
export function useSession<T extends Watchable>(session: T): T {
  useSyncExternalStore(session.subscribe, session.getVersion);
  return session;
}

/** Redraw every `ms`, for countdowns. */
export function useTicking(ms: number, on = true) {
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    if (!on) return;
    const t = setInterval(redraw, ms);
    return () => clearInterval(t);
  }, [ms, on]);
}
