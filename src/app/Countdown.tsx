import { useTicking } from "./useSession";

/** Time left in a phase. Plain and calm on purpose: time is a cap, not a race. */
export function Countdown({ remaining, paused }: { remaining: () => number | null; paused?: boolean }) {
  const ms = remaining();
  useTicking(500, ms !== null && !paused);
  if (ms === null) return null;
  const s = Math.ceil(ms / 1000);
  return (
    <span className="mp-timer" role="timer" aria-label={`${s} seconds left`}>
      {Math.floor(s / 60)}:{String(s % 60).padStart(2, "0")}
    </span>
  );
}
