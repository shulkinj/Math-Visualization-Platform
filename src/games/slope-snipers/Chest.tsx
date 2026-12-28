import { C, MANIM } from "../../theme/colors";
import { lookOf, Marker } from "./identity";

/** Planks, so floating treasure never looks like anyone's vault. */
const WOOD = "#9a6a5c";

/**
 * A treasure chest about 2 units wide, centered on 0. Your own are gold; others carry their owner's color and shape.
 * Floating treasure is wooden, with its value on the front.
 */
export function Chest({ slot, value }: { slot?: number | null; value?: number }) {
  const color = value ? WOOD : slot === undefined ? MANIM.GOLD_B : lookOf(slot).color;
  return (
    <g className="ss-vault" stroke="var(--bg)" strokeWidth={0.12}>
      <path d="M-1 -0.1V-0.45A0.45 0.45 0 0 1 -0.55 -0.9H0.55A0.45 0.45 0 0 1 1 -0.45V-0.1z" fill={color} />
      <path d="M-1 0H1V0.85H-1z" fill={color} />
      {value ? (
        <g transform="translate(0 0.05)">
          <circle r={0.72} fill={C.YELLOW} />
          <text className="ss-value" fontSize={1.15} textAnchor="middle" dominantBaseline="central">
            {value}
          </text>
        </g>
      ) : slot === undefined ? (
        <circle cy={0.2} r={0.26} fill="var(--bg)" />
      ) : (
        <g transform="translate(0 0.4)">
          <Marker slot={slot} r={0.36} />
        </g>
      )}
    </g>
  );
}
