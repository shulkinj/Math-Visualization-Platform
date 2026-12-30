import { useEffect, useRef, useState } from "react";
import type { ThumbnailDef } from "../../core/types";

const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const noMouse = () => window.matchMedia("(hover: none)").matches;

/** How much of a picture has to be on the screen before it plays. */
const IN_VIEW = 0.6;

interface Props {
  thumbnail: ThumbnailDef;
  /** Raise this to play it again. While it's playing, it finishes instead of starting over. */
  replay?: number;
  /** A small one never plays by itself, only when `replay` goes up. */
  small?: boolean;
}

/**
 * An activity's moving picture. It plays when it comes into view, then rests on its last frame, so a page full of them
 * settles down. With no mouse to play it again, it plays every time it comes back into view. Off the screen it stops
 * at once. With reduced motion, it's always the last frame.
 */
export function Thumbnail({ thumbnail, replay = 0, small = false }: Props) {
  const svg = useRef<SVGSVGElement>(null);
  const play = useRef<() => void>(null);
  const [t, setT] = useState(() => (small || still() ? 1 : 0));

  useEffect(() => {
    if (still()) return;
    let frame = 0; // 0 when it isn't playing
    let onScreen = false;
    let due = !small; // plays as soon as it's in view
    const start = () => {
      due = false;
      if (frame) return; // let it finish instead of starting over
      let from: number | undefined;
      const step = (now: number) => {
        from ??= now;
        const next = Math.min(1, (now - from) / (thumbnail.seconds * 1000));
        setT(next);
        frame = next < 1 ? requestAnimationFrame(step) : 0;
      };
      frame = requestAnimationFrame(step);
    };
    // Reaching a card with Tab scrolls to it, so it may not be on the screen yet.
    play.current = () => {
      if (onScreen) start();
      else due = true;
    };
    const seen = new IntersectionObserver(
      (entries) => {
        const { isIntersecting, intersectionRatio } = entries.at(-1)!;
        if (onScreen && !isIntersecting) {
          cancelAnimationFrame(frame);
          frame = 0;
          setT(1);
          due = !small && noMouse();
        }
        onScreen = isIntersecting;
        if (due && intersectionRatio >= IN_VIEW) start();
      },
      { threshold: [0, IN_VIEW] },
    );
    seen.observe(svg.current!);
    return () => {
      seen.disconnect();
      cancelAnimationFrame(frame);
      play.current = null;
    };
  }, [thumbnail, small]);

  useEffect(() => {
    if (replay > 0) play.current?.();
  }, [replay]);

  return (
    <svg ref={svg} viewBox="0 0 160 90" aria-hidden="true" focusable="false">
      {thumbnail.draw(t)}
    </svg>
  );
}
