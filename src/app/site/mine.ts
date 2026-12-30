import { useEffect, useSyncExternalStore } from "react";
import type { Leaving } from "../../components/site/SignOut";
import { useSignedIn } from "../../components/site/useSignedIn";
import type { Mine, MineState } from "../../classroom/student/mine";
import type { StudentHome } from "../../core/classApi";
import type { SignedInAs } from "../../core/signedIn";

/** Class mode's code, which only a signed-in browser downloads. A standalone file has none. */
const student = import.meta.env.VITE_STANDALONE_ID ? null : () => import("../../classroom/student/mine");
const teacher = import.meta.env.VITE_STANDALONE_ID ? null : () => import("../../classroom/leave");

let known: Mine | null = null;
const listeners = new Set<() => void>();
const changed = () => {
  for (const l of listeners) l();
};
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
const get = (): MineState | null => known?.get() ?? null;

async function bring(): Promise<Mine | null> {
  if (!known && student) {
    const { mine } = await student();
    if (!known) {
      known = mine;
      mine.subscribe(changed);
      changed();
    }
  }
  return known;
}

/** The signed-in student's homework and progress if this browser already has them. Asks nobody. */
export function useKnown(): StudentHome | null {
  const role = useSignedIn();
  const state = useSyncExternalStore(subscribe, get);
  return role === "student" && state?.sure ? state.home : null;
}

/**
 * For Learn and Practice: asks for a signed-in student's homework and progress, once, and again after work is saved.
 * The request is the same from every page. A visitor or a teacher sends nothing. If it fails, `home` stays null and
 * the page is the one a visitor sees.
 */
export function useMine(): { home: StudentHome | null; waiting: boolean } {
  const role = useSignedIn();
  const state = useSyncExternalStore(subscribe, get);
  const home = useKnown();
  const stale = state?.stale ?? true;
  useEffect(() => {
    if (role !== "student") return;
    void bring().then(
      (mine) => mine?.freshen(),
      () => {
        // The code didn't load, perhaps with no connection.
      },
    );
  }, [role, stale]);
  return { home, waiting: role === "student" && !home && !state?.problem };
}

/** Signs out from the top bar. */
export async function leave(role: SignedInAs, anyway: boolean): Promise<Leaving> {
  try {
    if (role === "teacher") return (await teacher?.())?.leaveTeacher() ?? "failed";
    return (await bring())?.leave(anyway) ?? "failed";
  } catch {
    return "failed";
  }
}
