import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { placeNote } from "./place";
import "./why.css";

/** For a button that sends an answer, when that answer has been sent already. */
export const ALREADY_SENT = "You've already checked this one. Change something first.";

const SHOWN_MS = 7000;
/** What was pressed, or a place on the screen for something that's dragged. */
type Place = Element | { x: number; y: number };
export type Say = (text: string, at: Place) => void;

/** Puts the note beside what it's about. False when that has scrolled out of sight. */
function place(el: HTMLElement, at: Place): boolean {
  const screen = { width: window.innerWidth, height: window.innerHeight };
  const about = at instanceof Element ? at.getBoundingClientRect() : { left: at.x, top: at.y, width: 0, height: 0 };
  const { left, top } = placeNote(about, el.getBoundingClientRect(), screen);
  el.style.left = `${left}px`;
  el.style.top = `${top}px`;
  return about.top + about.height >= 0 && about.top <= screen.height;
}

/**
 * A short note beside an input that can't do anything, so that nothing a student tries is met with silence. It's never
 * an answer: nothing is sent or counted. Put `note` anywhere in the page. It shows above everything else, and goes at
 * the next press, or by itself.
 */
export function useWhy(): { say: Say; note: ReactNode } {
  const [said, setSaid] = useState<{ text: string; at: Place } | null>(null);
  const box = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const el = box.current;
    if (!said || !el) return;
    // The top layer, so that it isn't cut off by the picture and still shows in full screen.
    el.showPopover?.();
    place(el, said.at);
  }, [said]);

  useEffect(() => {
    if (!said) return;
    const hide = () => setSaid(null);
    const timer = window.setTimeout(hide, SHOWN_MS);
    // A button may scroll into view just as it's pressed, so its note goes with it.
    const follow = () => {
      if (!(said.at instanceof Element) || !box.current || !place(box.current, said.at)) hide();
    };
    const events = ["pointerdown", "keydown", "resize"] as const;
    events.forEach((e) => window.addEventListener(e, hide, true));
    window.addEventListener("scroll", follow, true);
    return () => {
      window.clearTimeout(timer);
      events.forEach((e) => window.removeEventListener(e, hide, true));
      window.removeEventListener("scroll", follow, true);
    };
  }, [said]);

  return {
    // While something is dragged past its limit this is called again and again, so the same note stays where it is.
    say: (text, at) => setSaid((was) => (was?.text === text && !(at instanceof Element) ? was : { text, at })),
    note: said && (
      <div ref={box} className="why-note" popover="manual" role="alert">
        {said.text}
      </div>
    ),
  };
}
