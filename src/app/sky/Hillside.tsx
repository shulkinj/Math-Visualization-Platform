import { TAU } from "./math";
import { setSkyPaused, useSky } from "./settings";

/*
 * The hills between the title and the activities, in units where the picture is 1440 by 240. They stay low, out of the
 * animation's way, except for a bell curve in the corner. The tree is a fractal.
 */
const far = (x: number) => 180 - 66 * Math.exp(-(((x - 1400) / 125) ** 2)) + 8 * Math.sin((x / 1440) * TAU * 1.2 + 2);
const near = (x: number) => 200 + 9 * Math.sin((x / 1440) * TAU * 1.1 + 3.6);

function crest(y: (x: number) => number) {
  const points = [];
  for (let x = 0; x <= 1440; x += 12) points.push(`${x},${y(x).toFixed(1)}`);
  return points.join(" ");
}

/** A tree whose every branch is a smaller copy of the whole. */
function Tree({ x, on, size, spread, lean = 0, levels = 6 }: { x: number; on: (x: number) => number; size: number; spread: number; lean?: number; levels?: number }) {
  let wood = "";
  const tips: [number, number][] = [];
  const grow = (px: number, py: number, angle: number, length: number, level: number) => {
    const [qx, qy] = [px + Math.sin(angle) * length, py - Math.cos(angle) * length];
    wood += `M${px.toFixed(1)} ${py.toFixed(1)}L${qx.toFixed(1)} ${qy.toFixed(1)}`;
    if (level === levels) return void tips.push([qx, qy]);
    grow(qx, qy, angle - spread + lean, length * 0.72, level + 1);
    grow(qx, qy, angle + spread + lean, length * 0.72, level + 1);
  };
  grow(0, 0, 0, size, 1);
  return (
    <g transform={`translate(${x} ${on(x) + 2})`}>
      <g className="hill-tree">
        <path d={wood} />
        {tips.map(([a, b], i) => (
          <circle key={i} cx={a.toFixed(1)} cy={b.toFixed(1)} r="1.5" />
        ))}
      </g>
    </g>
  );
}

/** Where the cat sits. */
const SPOT = 1322;

/** The hills, with a cat who knows the name of the math above it, and links to its Wikipedia page. */
export function Hillside({ topic }: { topic?: string }) {
  const { now, paused } = useSky();
  return (
    <div className="hillside" data-topic={topic} data-paused={paused || undefined}>
      <svg viewBox="0 0 1440 240" preserveAspectRatio="xMaxYMax slice">
        <g aria-hidden="true">
          <polygon className="hill far" points={`0,241 ${crest(far)} 1440,241`} />
          <Tree x={1408} on={far} size={18} spread={0.45} />
          <polygon className="hill" points={`0,241 ${crest(near)} 1440,241`} />
        </g>
        {now && (
          <a className="hill-secret" href={`https://en.wikipedia.org/wiki/${encodeURIComponent(now.wiki)}`} target="_blank" rel="noopener noreferrer" aria-label={`${now.name}, on Wikipedia (opens in a new tab)`}>
            <g transform={`translate(${SPOT} ${near(SPOT) + 4})`}>
              <rect className="reach" x="-54" y="-90" width="108" height="106" rx="16" />
              <path className="solid" d="M-15 0C-19 -20 -12 -27 -9 -32C-16 -36 -17 -44 -15 -58L-7 -51H5L13 -58C15 -44 14 -36 7 -32C15 -25 19 -13 16 0ZM15 -2C30 -1 32 -12 27 -20C25 -24 30 -27 33 -22C40 -9 34 5 15 3Z" />
              <path className="shut" d="M-9 -42Q-6.500 -39.500 -4 -42M2 -42Q4.500 -39.500 7 -42" />
              <path className="lit" d="M-9.500 -42a3.200 3.200 0 1 0 6.400 0a3.200 3.200 0 1 0 -6.400 0M1.500 -42a3.200 3.200 0 1 0 6.400 0a3.200 3.200 0 1 0 -6.400 0" />
              <text x="0" y="-84" textAnchor="middle">
                {now.name} ↗
              </text>
            </g>
          </a>
        )}
      </svg>
      <button className="hill-pause" onClick={() => setSkyPaused(!paused)} aria-label={paused ? "Play the background animation" : "Pause the background animation"}>
        <svg viewBox="0 0 20 20" aria-hidden="true">
          <path d={paused ? "M6 4L16 10L6 16Z" : "M6 4V16M14 4V16"} />
        </svg>
      </button>
    </div>
  );
}
