import { useState } from "react";

/** Counts how often something has been hovered or reached with the keyboard, which plays its picture again. */
export function useReplay() {
  const [plays, setPlays] = useState(0);
  return [plays, () => setPlays((n) => n + 1)] as const;
}
