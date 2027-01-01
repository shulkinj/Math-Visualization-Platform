import type { XY } from "../../core/constructions";

/** The dotted circle where the needle goes. */
export const Needle = ({ at: [x, y] }: { at: XY }) => (
  <g className="ruler-needle">
    <circle cx={x} cy={y} r={14} />
    <circle className="pin" cx={x} cy={y} r={3} />
  </g>
);

/** A compass standing on the paper: the needle, two legs that open as wide as they're set, and a pencil. */
export function Compass({ needle, pencil }: { needle: XY; pencil: XY }) {
  const [dx, dy] = [pencil[0] - needle[0], pencil[1] - needle[1]];
  const wide = Math.sqrt(dx * dx + dy * dy);
  const leg = Math.max(76, wide * 0.85);
  // The hinge stays over the middle as it turns, so it seems to stand up from the page.
  const hinge: XY = [needle[0] + dx / 2, needle[1] + dy / 2 - Math.sqrt(leg * leg - (wide * wide) / 4) * 0.85];
  const lead: XY = [pencil[0] + (hinge[0] - pencil[0]) * 0.2, pencil[1] + (hinge[1] - pencil[1]) * 0.2];
  return (
    <g className="ruler-compass">
      <Needle at={needle} />
      <path d={`M${needle} L${hinge} L${lead}`} />
      <path className="lead" d={`M${lead} L${pencil}`} />
      <path d={`M${hinge} v-13`} />
      <circle className="hinge" cx={hinge[0]} cy={hinge[1]} r={6} />
    </g>
  );
}
