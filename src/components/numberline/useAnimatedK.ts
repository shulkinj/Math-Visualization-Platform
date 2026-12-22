import { useReducedMotion } from "motion/react";
import { useEffect } from "react";
import { factorOf, type Op } from "../../core/numberline";
import { useTween } from "../../core/animation";

const DURATION = 1; // seconds

/** The multiplier (or shift) that leaves every number where it is. */
export const identityK = (op: Op) => (op === "add" ? 0 : 1);

/**
 * The value of k to draw right now, gliding to `target` over about a second.
 * Jumps when the user prefers reduced motion, or when there's nothing to glide to (dividing by 0).
 *
 * For "divide" the glide is on 1/k, so the points pass smoothly through 0 instead of flying off;
 * midway, shownK can briefly be ±Infinity, which `transform` handles (x / Infinity is 0).
 *
 * `fromRest` starts at the identity and glides on mount, for scenes that appear already moving.
 */
export function useAnimatedK(target: number, op: Op = "multiply", fromRest = false): [shownK: number, moving: boolean] {
  const reduced = useReducedMotion();
  const goal = factorOf(op, target);
  const rest = identityK(op);
  const [factor, animateTo, setFactor] = useTween(fromRest && !reduced ? rest : (goal ?? rest), {
    duration: DURATION,
  });
  useEffect(() => {
    if (goal === undefined || reduced) setFactor(goal ?? rest);
    else animateTo(goal);
  }, [goal, rest, reduced, animateTo, setFactor]);

  if (goal === undefined || reduced || Math.abs(factor - goal) < 1e-6) return [target, false];
  return [op === "divide" ? 1 / factor : factor, true];
}
