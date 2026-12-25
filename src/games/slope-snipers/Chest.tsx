import { MANIM } from "../../theme/colors";
import { lookOf, Marker } from "./identity";

/** A treasure chest about 2 units wide, centered on 0. Your own are gold; others carry their owner's color and shape. */
export function Chest({ slot }: { slot?: number | null }) {
  const color = slot === undefined ? MANIM.GOLD_B : lookOf(slot).color;
  return (
    <g className="ss-vault" stroke="#000" strokeWidth={0.12}>
      <path d="M-1 -0.1V-0.45A0.45 0.45 0 0 1 -0.55 -0.9H0.55A0.45 0.45 0 0 1 1 -0.45V-0.1z" fill={color} />
      <path d="M-1 0H1V0.85H-1z" fill={color} />
      {slot === undefined ? (
        <circle cy={0.2} r={0.26} fill="#000" />
      ) : (
        <g transform="translate(0 0.4)">
          <Marker slot={slot} r={0.36} />
        </g>
      )}
    </g>
  );
}
