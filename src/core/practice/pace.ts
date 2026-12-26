import type { Attempt } from "./session";
import type { AnyPractice } from "./types";

type Timed = Pick<Attempt, "index" | "checked" | "tryNumber"> & { seconds: number };

/** Whether a first answer came sooner than the activity expects of anyone. Later tries are often quick, and fine. */
export function isFast(practice: AnyPractice, problems: readonly unknown[], a: Timed): boolean {
  if (a.tryNumber !== 1) return false;
  try {
    return a.seconds < practice.quick(problems[a.index], a.checked.correct);
  } catch {
    // A problem saved long ago may no longer suit the activity's code.
    return false;
  }
}

/** How fast a set is going: problems answered surprisingly fast, and the middle time to a first answer. */
export function paceOf(practice: AnyPractice, problems: readonly unknown[], attempts: readonly Timed[]) {
  const first = attempts.filter((a) => a.tryNumber === 1);
  return {
    fast: first.filter((a) => isFast(practice, problems, a)).length,
    usualSeconds: median(first.map((a) => a.seconds)),
  };
}

/** The middle one. One long break doesn't move it, as it would an average. */
export function median(list: readonly number[]): number | null {
  if (!list.length) return null;
  const s = [...list].sort((a, b) => a - b);
  const half = s.length >> 1;
  return Math.round(s.length % 2 ? s[half] : (s[half - 1] + s[half]) / 2);
}
