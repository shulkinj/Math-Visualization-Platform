import { animate } from "motion";
import { useCallback, useEffect, useRef, useState } from "react";

/** Manim's default rate function, `smooth`: a normalized sigmoid that eases in and out. */
export function smooth(t: number, inflection = 10): number {
  const sigmoid = (x: number) => 1 / (1 + Math.exp(-x));
  const error = sigmoid(-inflection / 2);
  const v = (sigmoid(inflection * (t - 0.5)) - error) / (1 - 2 * error);
  return Math.min(1, Math.max(0, v));
}

/** Manim's `there_and_back`: goes 0 → 1 → 0. */
export const thereAndBack = (t: number) => smooth(t < 0.5 ? 2 * t : 2 * (1 - t));

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/**
 * A number that animates smoothly to a target, 3b1b-style.
 * Returns [value, animateTo, setImmediately].
 */
export function useTween(initial: number, { duration = 1, ease = smooth } = {}) {
  const [value, setValue] = useState(initial);
  const valueRef = useRef(initial);
  const controls = useRef<{ stop: () => void } | null>(null);

  const set = useCallback((v: number) => {
    controls.current?.stop();
    valueRef.current = v;
    setValue(v);
  }, []);

  const animateTo = useCallback(
    (target: number, opts?: { duration?: number }) => {
      controls.current?.stop();
      controls.current = animate(valueRef.current, target, {
        duration: opts?.duration ?? duration,
        ease,
        onUpdate: (v) => {
          valueRef.current = v;
          setValue(v);
        },
      });
    },
    [duration, ease],
  );

  useEffect(() => () => controls.current?.stop(), []);

  return [value, animateTo, set] as const;
}
