import type { KeyboardEvent, PointerEvent } from "react";
import { C } from "../../theme/colors";
import type { Point } from "./Corner";

interface Props {
  at: Point;
  label: string;
  value: number;
  /** What a screen reader says instead of the number. */
  says?: string;
  onHold: () => void;
  onArrow: (x: -1 | 0 | 1, y: -1 | 0 | 1) => void;
}

/** A yellow dot to drag. The picture around it follows the pointer, and calls `onHold` to know which dot. */
export function Handle({ at: [x, y], label, value, says, onHold, onArrow }: Props) {
  const arrow = (e: KeyboardEvent) => {
    const x = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0;
    const y = e.key === "ArrowDown" ? -1 : e.key === "ArrowUp" ? 1 : 0;
    if (!x && !y) return;
    e.preventDefault();
    onArrow(x, y);
  };
  return (
    <g
      className="ays-dot"
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={360}
      aria-valuenow={value}
      aria-valuetext={says}
      onPointerDown={(e: PointerEvent<SVGGElement>) => {
        if (!e.isPrimary) return;
        onHold();
        e.currentTarget.ownerSVGElement?.setPointerCapture(e.pointerId);
      }}
      onKeyDown={arrow}
    >
      <circle cx={x} cy={y} r={22} fill="transparent" />
      <circle className="ring" cx={x} cy={y} r={15} />
      <circle cx={x} cy={y} r={9} fill={C.YELLOW} stroke={C.BG} strokeWidth={2} />
    </g>
  );
}
