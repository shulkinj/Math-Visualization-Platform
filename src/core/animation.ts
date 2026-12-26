import { animate } from "motion";
import { useCallback, useEffect, useRef, useState } from "react";
import { smooth } from "./easing";

export { lerp, smooth, thereAndBack } from "./easing";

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
