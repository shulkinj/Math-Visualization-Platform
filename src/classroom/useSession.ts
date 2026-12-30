import { useCallback, useEffect, useRef, useState } from "react";
import type { ClassSession } from "../core/classApi";
import { SESSION_CHANNEL } from "../core/signedIn";
import { getSession, getWorkspace, type Problem } from "./api";

type Role = NonNullable<ClassSession["role"]>;
export type SessionState = { is: "loading" } | { is: "signed-in" } | { is: "problem"; problem: Problem };

/** Tells this browser's other tabs that someone signed in or out. */
export function tellOtherTabs() {
  const channel = new BroadcastChannel(SESSION_CHANNEL);
  channel.postMessage("changed");
  channel.close();
}

/**
 * Whether someone with this role is signed in, kept up to date: when their time runs out, when another tab signs
 * out, and when a sleeping computer wakes. `onHide` runs the moment they might not be, before the server is asked,
 * so that nothing private stays on the screen meanwhile.
 */
export function useSession(role: Role, onHide?: () => void) {
  const [state, setState] = useState<SessionState>({ is: "loading" });
  /** By this computer's clock. */
  const [deadline, setDeadline] = useState<number | null>(null);
  const hide = useRef(onHide);
  useEffect(() => {
    hide.current = onHide;
  }, [onHide]);

  /** Asks the server. True if someone with this role is signed in. */
  const check = useCallback(async () => {
    const session = await getSession();
    const problem: Problem | null = !session.ok
      ? session.problem
      : session.data.role === null
        ? "signed-out"
        : session.data.role !== role
          ? "not-allowed"
          : null;
    if (problem || !session.ok || session.data.endsAt === null) {
      hide.current?.();
      setDeadline(null);
      setState({ is: "problem", problem: problem ?? "signed-out" });
      return false;
    }
    setDeadline(Date.now() + session.data.endsAt - session.data.now);
    setState({ is: "signed-in" });
    return true;
  }, [role]);

  // Opening a teacher's page counts as using it. Checking again later doesn't.
  useEffect(() => {
    void (async () => {
      if (role === "teacher") {
        const session = await getSession();
        if (session.ok && session.data.role === "teacher") await getWorkspace();
      }
      await check();
    })();
  }, [check, role]);

  useEffect(() => {
    const channel = new BroadcastChannel(SESSION_CHANNEL);
    channel.onmessage = () => {
      hide.current?.();
      void check();
    };
    // Leaving the page: the browser may keep a copy of it for the Back button.
    const onLeave = () => hide.current?.();
    const onReturn = (e: PageTransitionEvent) => e.persisted && void check();
    window.addEventListener("pagehide", onLeave);
    window.addEventListener("pageshow", onReturn);
    return () => {
      channel.close();
      window.removeEventListener("pagehide", onLeave);
      window.removeEventListener("pageshow", onReturn);
    };
  }, [check]);

  useEffect(() => {
    if (deadline === null) return;
    const timer = setTimeout(() => void check(), Math.max(1000, deadline - Date.now() + 500));
    const onShow = () => {
      if (document.visibilityState !== "visible") return;
      // A computer that was asleep missed the timer, so don't wait for the server's answer.
      if (Date.now() >= deadline) hide.current?.();
      void check();
    };
    document.addEventListener("visibilitychange", onShow);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onShow);
    };
  }, [deadline, check]);

  // Typing names sends nothing, so say now and then that the teacher is still here.
  useEffect(() => {
    if (role !== "teacher" || state.is !== "signed-in") return;
    let last = Date.now();
    const onUse = () => {
      if (Date.now() - last < 5 * 60_000) return;
      last = Date.now();
      void getWorkspace().then(check);
    };
    window.addEventListener("keydown", onUse);
    window.addEventListener("pointerdown", onUse);
    return () => {
      window.removeEventListener("keydown", onUse);
      window.removeEventListener("pointerdown", onUse);
    };
  }, [role, state.is, check]);

  return { state, check };
}
