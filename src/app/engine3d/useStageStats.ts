import { type RefObject, useEffect, useState } from "react";
import type { StageHandle, StageStats } from "../../components/stage3d";

/** A stage's numbers, read twice a second. */
export function useStageStats(stage: RefObject<StageHandle | null>): StageStats | null {
  const [stats, setStats] = useState<StageStats | null>(null);
  useEffect(() => {
    const timer = setInterval(() => setStats(stage.current?.stats() ?? null), 500);
    return () => clearInterval(timer);
  }, [stage]);
  return stats;
}
