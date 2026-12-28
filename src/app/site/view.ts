import { useLayoutEffect } from "react";
import { useLocation, useNavigationType } from "react-router";
import type { SectionName } from "./TopBar";

/** What a list is narrowed to. `filter` is a subject, or a kind of game on the Play page. */
export interface View {
  filter: string | null;
  search: string;
}
/** Learn and Practice share theirs, so choosing Algebra in one is choosing it in both. Play has its own. */
const last: Record<"math" | "games", View> = {
  math: { filter: null, search: "" },
  games: { filter: null, search: "" },
};
const shelf = (section: SectionName) => (section === "play" ? "games" : "math");
export const lastView = (section: SectionName) => last[shelf(section)];
export const rememberView = (section: SectionName, view: View) => (last[shelf(section)] = view);

/** How far down each section's list was. All of this lasts only while the page is open. */
const spots: Partial<Record<SectionName, number>> = {};

/** Put this on a link that goes back to a list, so that it opens where it was left. */
export const BACK = { back: true };

/** Opens a list where it was left after going back to it, and at the top otherwise. */
export function useSpot(section: SectionName) {
  const { state } = useLocation() as { state: { back?: boolean } | null };
  const back = useNavigationType() === "POP" || !!state?.back;
  useLayoutEffect(() => {
    window.scrollTo(0, back ? (spots[section] ?? 0) : 0);
    // Not measured on the way out: by then the next page may already have changed the scroll bar.
    const note = () => (spots[section] = window.scrollY);
    window.addEventListener("scroll", note, { passive: true });
    return () => window.removeEventListener("scroll", note);
    // Only on arriving.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
