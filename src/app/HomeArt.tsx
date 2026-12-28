/** The same scattered numbers every time, from 0 to 1. */
const random = (n: number) => {
  const x = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return x - Math.floor(x);
};
const line = (from: number, to: number, step: number, y: (x: number) => number) => {
  const points = [];
  for (let x = from; x <= to; x += step) points.push(`${x},${y(x).toFixed(1)}`);
  return points.join(" ");
};

const TAU = Math.PI * 2;

/** The night sky behind the title. The math animation (sky/Sky.tsx) is behind it. */
export function Stars() {
  return (
    <svg className="hero-art" viewBox="0 0 1440 620" preserveAspectRatio="xMidYMin slice" aria-hidden="true">
      {Array.from({ length: 45 }, (_, i) => (
        <circle
          key={i}
          cx={(random(i) * 1440).toFixed(1)}
          cy={(random(i + 500) * 620).toFixed(1)}
          r={(0.5 + random(i + 900) ** 3 * 1.4).toFixed(2)}
          fill="var(--fg)"
          opacity={(0.2 + random(i + 300) * 0.55).toFixed(2)}
        />
      ))}
    </svg>
  );
}

/**
 * The top of a topic's band: two sheets of paper with sine waves for edges, drifting opposite ways.
 * Each is drawn twice over and slides by exactly half, so it never jumps.
 */
export function Waves({ seed }: { seed: number }) {
  return (
    <div className="waves" aria-hidden="true">
      {[2, 3].map((n) => {
        const y = (x: number) => 20 + n * 17 + (22 / n) * Math.sin((x / 1440) * TAU * n + seed * 2.1 + n * 1.7) + 7 * Math.sin((x / 1440) * TAU * (n + 2) + seed);
        const edge = line(0, 2880, 12, y);
        return (
          <svg key={n} viewBox="0 0 2880 110" preserveAspectRatio="none">
            <polygon points={`0,111 ${edge} 2880,111`} />
          </svg>
        );
      })}
    </div>
  );
}
