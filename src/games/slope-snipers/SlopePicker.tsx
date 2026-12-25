import { useEffect, useRef, type ReactNode } from "react";
import type { Direction } from "../../core/math";
import { MAX_RISE, MAX_RUN, VERTICAL } from "./board";

const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));

/** Choose a line by rise and run, with buttons or the arrow keys. `children` go underneath. */
export function SlopePicker({
  aim,
  setAim,
  disabled,
  children,
}: {
  aim: Direction;
  setAim: (d: Direction) => void;
  disabled: boolean;
  children: ReactNode;
}) {
  const vertical = aim.run === 0;
  // Remember the slanted line while trying straight up and down.
  const slanted = useRef<Direction>(vertical ? { rise: 1, run: 1 } : aim);
  const set = (d: Direction) => {
    if (d.run > 0) slanted.current = d;
    setAim(d);
  };
  const rise = (by: number) => !vertical && set({ ...aim, rise: clamp(aim.rise + by, -MAX_RISE, MAX_RISE) });
  const run = (by: number) => !vertical && set({ ...aim, run: clamp(aim.run + by, 1, MAX_RUN) });

  const keys = useRef<(e: KeyboardEvent) => void>(() => {});
  useEffect(() => {
    keys.current = (e) => {
      const target = e.target as HTMLElement | null;
      if (disabled || e.ctrlKey || e.metaKey || e.altKey || target?.closest("input, select, textarea")) return;
      const move = {
        ArrowUp: () => rise(1),
        ArrowDown: () => rise(-1),
        ArrowRight: () => run(1),
        ArrowLeft: () => run(-1),
      };
      const go = move[e.key as keyof typeof move];
      if (!go) return;
      e.preventDefault();
      go();
    };
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => keys.current(e);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="ss-aim">
      <Stepper label="Rise" value={aim.rise} off={vertical || disabled} step={rise} min={-MAX_RISE} max={MAX_RISE} />
      <Stepper label="Run" value={aim.run} off={vertical || disabled} step={run} min={1} max={MAX_RUN} />
      <button aria-pressed={vertical} disabled={disabled} onClick={() => set(vertical ? slanted.current : VERTICAL)}>
        Straight up and down
      </button>
      <p className="ss-words" aria-live="polite">
        {describe(aim)}
      </p>
      {children}
    </div>
  );
}

function describe({ rise, run }: Direction): string {
  if (run === 0) return "Straight up and down";
  if (rise === 0) return `Flat: right ${run}`;
  return `${rise > 0 ? "Up" : "Down"} ${Math.abs(rise)}, right ${run}`;
}

export function Stepper({
  label,
  value,
  off,
  step,
  min,
  max,
}: {
  label: string;
  value: number;
  off: boolean;
  step: (by: number) => void;
  min: number;
  max: number;
}) {
  return (
    <div className="ss-stepper" role="group" aria-label={label}>
      <span>{label}</span>
      <button aria-label={`${label}: one less`} disabled={off || value <= min} onClick={() => step(-1)}>
        −
      </button>
      <output>{off && label === "Run" && value === 0 ? "–" : value < 0 ? `−${-value}` : value}</output>
      <button aria-label={`${label}: one more`} disabled={off || value >= max} onClick={() => step(1)}>
        +
      </button>
    </div>
  );
}
