import { useLayoutEffect, useState } from "react";
import { useLocation, useNavigationType } from "react-router";
import type { SectionName } from "../../components/site/TopBar";

/** What a list is narrowed to. `filter` is a subject, or a kind of game on the Play page. */
export interface View {
  filter: string | null;
  search: string;
}
const EVERYTHING: View = { filter: null, search: "" };

/** Play's choice, which stays while the page is open. */
let games = EVERYTHING;
export const lastGames = () => games;
export const rememberGames = (view: View) => (games = view);

/** Put this on a link that goes back to a list, so that it opens where it was left. */
export const BACK = { back: true };

/**
 * How each list was left: what was searched for, and how far down it was. Lists are told apart by their addresses,
 * because each subject has its own. All of this lasts only while the page is open, and none of it is sent anywhere.
 */
const places = new Map<string, { view: View; spot: number }>();
const last: Partial<Record<SectionName, string>> = {};

const HOME: Record<SectionName, string> = { learn: "/", practice: "/practice", play: "/play" };
/** Where "← Learn" and "← Practice" go: the subject you were in, if there was one. */
export const lastAddress = (section: SectionName) => last[section] ?? HOME[section];

/** This list's address, and how it was left if you've gone back to it. */
export function useReturn() {
  const { pathname, search, state } = useLocation() as ReturnType<typeof useLocation> & {
    state: { back?: boolean } | null;
  };
  const address = pathname + search;
  const back = useNavigationType() === "POP" || !!state?.back;
  // Only what was true on arriving counts.
  const [left] = useState(() => (back ? places.get(address) : undefined));
  return { address, left };
}

/** Learn's and Practice's search. It starts empty, except after going back. */
export function useView(address: string, left: { view: View } | undefined) {
  const [view, setView] = useState(left?.view ?? EVERYTHING);
  useLayoutEffect(() => {
    places.set(address, { spot: 0, ...places.get(address), view });
  }, [address, view]);
  return [view, (next: Partial<View>) => setView((v) => ({ ...v, ...next }))] as const;
}

/** Opens a list where it was left after going back to it. Otherwise `arrive` decides, or it opens at the top. */
export function useSpot(section: SectionName, address: string, spot: number | undefined, arrive?: () => void) {
  useLayoutEffect(() => {
    last[section] = address;
    if (spot !== undefined) scrollToExactly(spot);
    else {
      window.scrollTo(0, 0);
      arrive?.();
    }
    // Not measured on the way out: by then the next page may already have changed the scroll bar.
    const note = () => places.set(address, { view: EVERYTHING, ...places.get(address), spot: window.scrollY });
    note();
    window.addEventListener("scroll", note, { passive: true });
    return () => window.removeEventListener("scroll", note);
    // Only on arriving.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}

/** Scrolls to a spot even if it's nearer the end than the page allows, by adding room under the last band. */
export function scrollToExactly(y: number) {
  const missing = y + window.innerHeight - document.documentElement.scrollHeight;
  const band = document.querySelector<HTMLElement>("[data-room]");
  if (missing > 0 && band) band.style.paddingBottom = `${parseFloat(getComputedStyle(band).paddingBottom) + missing}px`;
  window.scrollTo(0, y);
}
