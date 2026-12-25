import { useEffect, useState } from "react";

/** Fly an element in an arc from another element to where it now sits. Moves only the transform and opacity. */
export function flyFrom(el: Element, from: DOMRect, { delay = 0, duration = 650, lift = 90 } = {}): Animation {
  const to = el.getBoundingClientRect();
  const dx = from.x + from.width / 2 - (to.x + to.width / 2);
  const dy = from.y + from.height / 2 - (to.y + to.height / 2);
  return el.animate(
    [
      { transform: `translate(${dx}px, ${dy}px) scale(0.6)`, opacity: 0 },
      { transform: `translate(${dx * 0.9}px, ${dy * 0.85 - lift * 0.4}px) scale(1)`, opacity: 1, offset: 0.15 },
      { transform: `translate(${dx * 0.4}px, ${dy * 0.35 - lift}px) scale(1.25)`, opacity: 1, offset: 0.6 },
      { transform: "none", opacity: 1 },
    ],
    { duration, delay, easing: "ease-in-out", fill: "backwards" },
  );
}

/** Milliseconds per frame over the last second: [average, worst]. For the FX lab. */
export function useFrameTimes(): [number, number] {
  const [times, setTimes] = useState<[number, number]>([0, 0]);
  useEffect(() => {
    let frame = 0;
    let last = performance.now();
    let from = last;
    let count = 0;
    let worst = 0;
    const loop = (now: number) => {
      worst = Math.max(worst, now - last);
      last = now;
      count++;
      if (now - from >= 1000) {
        setTimes([(now - from) / count, worst]);
        [from, count, worst] = [now, 0, 0];
      }
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, []);
  return times;
}
