import { animate } from "motion";
import { useReducedMotion } from "motion/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { smooth } from "../../core/animation";

/**
 * One clock for a whole animation. Everything on screen is worked out from `t` (seconds), so the
 * number line and the arithmetic can never drift apart, and skipping is just jumping to the end.
 */
export function usePlayhead() {
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(false);
  const run = useRef<{ stop: () => void; finish: () => void } | null>(null);
  const reduced = useReducedMotion();

  const stop = useCallback(() => {
    run.current?.stop();
    run.current = null;
  }, []);

  const play = useCallback(
    (total: number, onDone?: () => void) => {
      stop();
      const finish = () => {
        stop();
        setT(total);
        setPlaying(false);
        onDone?.();
      };
      if (reduced) return finish();
      setT(0);
      setPlaying(true);
      const controls = animate(0, total, { duration: total, ease: "linear", onUpdate: setT, onComplete: finish });
      run.current = { stop: () => controls.stop(), finish };
    },
    [reduced, stop],
  );
  const finish = useCallback(() => run.current?.finish(), []);

  useEffect(() => stop, [stop]);
  return { t, playing, play, finish };
}

/** How far through a step we are at time t: 0 before it starts, 1 once it's over, eased between. */
export const step = (t: number, start: number, duration: number) =>
  smooth(Math.min(1, Math.max(0, (t - start) / duration)));
