import { useState } from "react";
import type { Draft, Sign } from "./logic";

/** The signs in the circles, and the circle the next one goes in. */
export function useSigns(
  count: number,
  { start = "", onChange }: { start?: string; onChange?: (circle: number) => void } = {},
) {
  const [signs, setSigns] = useState<Draft>(() => Array.from({ length: count }, (_, i) => (start[i] as Sign) ?? null));
  const [at, setAt] = useState(0);
  return {
    signs,
    at,
    select: setAt,
    /** Fills the chosen circle, or empties it. A circle that was empty hands over to the next empty one. */
    put: (sign: Sign | null) => {
      const next = signs.map((s, i) => (i === at ? sign : s));
      setSigns(next);
      onChange?.(at);
      if (sign === null || signs[at] !== null) return;
      const empty = next.findIndex((_, i) => next[(at + i) % count] === null);
      if (empty >= 0) setAt((at + empty) % count);
    },
    restart: () => {
      setSigns(signs.map(() => null));
      setAt(0);
    },
  };
}
export type SignsState = ReturnType<typeof useSigns>;
