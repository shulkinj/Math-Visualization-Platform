import { useEffect, useRef, useState } from "react";
import type { ThumbnailDef } from "../../core/types";

const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * An activity's small moving picture. It plays once when it scrolls into view, then rests on its last frame, so a page
 * full of them settles down. Raise `replay` to play it again. With reduced motion, it's always the last frame.
 */
export function Thumbnail({ thumbnail, replay = 0 }: { thumbnail: ThumbnailDef; replay?: number }) {
  const svg = useRef<SVGSVGElement>(null);
  const play = useRef<() => void>(null);
  const [t, setT] = useState(() => (still() ? 1 : 0));

  useEffect(() => {
    if (still()) return;
    let frame = 0; // 0 when it isn't playing
    play.current = () => {
      if (frame) return; // let it finish instead of starting over
      let start: number | undefined;
      const step = (now: number) => {
        start ??= now;
        const next = Math.min(1, (now - start) / (thumbnail.seconds * 1000));
        setT(next);
        frame = next < 1 ? requestAnimationFrame(step) : 0;
      };
      frame = requestAnimationFrame(step);
    };
    const seen = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        seen.disconnect();
        play.current?.();
      },
      { threshold: 0.6 },
    );
    seen.observe(svg.current!);
    return () => {
      seen.disconnect();
      cancelAnimationFrame(frame);
      play.current = null;
    };
  }, [thumbnail]);

  useEffect(() => {
    if (replay > 0) play.current?.();
  }, [replay]);

  return (
    <svg ref={svg} viewBox="0 0 160 90" aria-hidden="true" focusable="false">
      {thumbnail.draw(t)}
    </svg>
  );
}
