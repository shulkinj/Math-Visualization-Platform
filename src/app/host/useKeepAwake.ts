import { useEffect, useState } from "react";

/** Ask the browser to keep the projector's screen on. Quietly does nothing where that isn't supported. */
export function useKeepAwake() {
  useEffect(() => {
    let lock: WakeLockSentinel | null = null;
    let done = false;
    const ask = async () => {
      if (document.hidden || !("wakeLock" in navigator)) return;
      try {
        lock = await navigator.wakeLock.request("screen");
        if (done) void lock.release();
      } catch {
        // Not allowed (battery saver, or a page without https). The game works anyway.
      }
    };
    void ask();
    document.addEventListener("visibilitychange", ask); // the browser drops the lock whenever the tab is hidden
    return () => {
      done = true;
      document.removeEventListener("visibilitychange", ask);
      void lock?.release();
    };
  }, []);
}

/**
 * Browsers slow down hidden tabs, and the game runs in this one. Puts a warning in the tab's title while
 * it's hidden, and returns true once it has been, until dismissed.
 */
export function useHiddenWarning(): [boolean, () => void] {
  const [wasHidden, setWasHidden] = useState(false);
  useEffect(() => {
    const title = document.title;
    const onChange = () => {
      if (document.hidden) setWasHidden(true);
      document.title = document.hidden ? "⚠ Keep this tab open: game running" : title;
    };
    document.addEventListener("visibilitychange", onChange);
    return () => {
      document.removeEventListener("visibilitychange", onChange);
      document.title = title;
    };
  }, []);
  return [wasHidden, () => setWasHidden(false)];
}
