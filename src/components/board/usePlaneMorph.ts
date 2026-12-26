import { animate } from "motion";
import { useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import type { HalfPlane } from "../../core/math";
import { drawnPlane, type DrawnPlane } from "./halfPlaneShape";

/** The nearest way round to an angle, so a flip turns half a circle and never more. */
const near = (from: number, to: number) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from));
const mix = (a: DrawnPlane, b: DrawnPlane, t: number): DrawnPlane => ({
  x: a.x + (b.x - a.x) * t,
  y: a.y + (b.y - a.y) * t,
  angle: a.angle + (b.angle - a.angle) * t,
});

/**
 * Half-planes to draw right now, springing to wherever `planes` says they should be. Jumps with reduced motion, with
 * `still`, or when a plane is added or taken away.
 */
export function usePlaneMorph(planes: readonly HalfPlane[], still = false): DrawnPlane[] {
  const reduced = useReducedMotion();
  const goal = planes.map(drawnPlane);
  const key = goal.map((h) => `${h.x},${h.y},${h.angle}`).join(";");
  const [shown, setShown] = useState(goal);
  const now = useRef(goal);
  const target = useRef(goal);
  useEffect(() => {
    target.current = goal;
  });
  useEffect(() => {
    const from = now.current;
    const set = (next: DrawnPlane[]) => {
      now.current = next;
      setShown(next);
    };
    if (reduced || still || from.length !== target.current.length) return set(target.current);
    const to = target.current.map((h, i) => ({ ...h, angle: near(from[i].angle, h.angle) }));
    const run = animate(0, 1, {
      type: "spring",
      stiffness: 260,
      damping: 24,
      onUpdate: (t) => set(to.map((h, i) => mix(from[i], h, t))),
    });
    return () => run.stop();
  }, [key, reduced, still]);
  // A plane that was just added has nothing to spring from yet.
  return shown.length === goal.length ? shown : goal;
}
