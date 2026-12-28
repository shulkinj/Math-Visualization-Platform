import { useLayoutEffect, useRef, useState } from "react";
import { Thumbnail } from "../components/thumbnail";
import { getThumbnail } from "../core/registry";
import type { VisualizationMeta } from "../core/types";
import type { Design } from "../theme/design";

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

/** The four-pointed light that every design shares. */
export function Spark({ x, y, r, color = "var(--yellow)", opacity = 1 }: { x: number; y: number; r: number; color?: string; opacity?: number }) {
  const q = r * 0.16;
  return (
    <path
      d={`M${x} ${y - r}Q${x + q} ${y - q} ${x + r} ${y}Q${x + q} ${y + q} ${x} ${y + r}Q${x - q} ${y + q} ${x - r} ${y}Q${x - q} ${y - q} ${x} ${y - r}Z`}
      fill={color}
      opacity={opacity}
    />
  );
}

function Stars({ count, width, height }: { count: number; width: number; height: number }) {
  return Array.from({ length: count }, (_, i) => (
    <circle
      key={i}
      cx={(random(i) * width).toFixed(1)}
      cy={(random(i + 500) * height).toFixed(1)}
      r={(0.5 + random(i + 900) ** 3 * 1.4).toFixed(2)}
      fill="var(--fg)"
      opacity={(0.2 + random(i + 300) * 0.55).toFixed(2)}
    />
  ));
}

const TAU = Math.PI * 2;

/** Decoration behind the title. It never takes clicks, and screen readers skip it. */
export function HeroArt({ design }: { design: Design }) {
  if (design === "moonrise") return <Moonrise />;
  if (design === "observatory") return <Orrery />;
  if (design === "hills") return <Hills />;
  if (design === "puzzle") return <Blocks />;
  return <Doodle />;
}

/** Only stars: the math animation (sky/Sky.tsx) is behind them. */
function Moonrise() {
  return (
    <svg className="hero-art" viewBox="0 0 1440 620" preserveAspectRatio="xMidYMin slice" aria-hidden="true">
      <Stars count={45} width={1440} height={620} />
    </svg>
  );
}

/**
 * The top of a topic's band in Moonrise: two sheets of paper with sine waves for edges, drifting opposite ways.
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

/** Circles turning into a sine wave. */
function Orrery() {
  const [cx, cy, r] = [1010, 370, 168];
  const a = -0.72;
  const wave = line(0, 460, 4, (x) => cy + r * Math.sin(a - x / 58)).split(" ").map((p) => p.split(",").map(Number));
  return (
    <svg className="hero-art" viewBox="0 0 1440 820" preserveAspectRatio="xMidYMin slice" aria-hidden="true">
      <Stars count={210} width={1440} height={820} />
      <g fill="none" stroke="var(--purple)">
        {[r + 34, r + 78, r + 130, r + 196].map((q, i) => (
          <circle key={q} cx={cx} cy={cy} r={q} opacity={0.34 - i * 0.07} strokeDasharray={i % 2 ? "2 7" : undefined} />
        ))}
      </g>
      <circle cx={cx} cy={cy} r={r} fill="var(--panel)" stroke="var(--blue)" strokeWidth="2.5" />
      <g stroke="var(--fg-dim)" opacity="0.5">
        <line x1={cx - r} x2={cx + r} y1={cy} y2={cy} />
        <line x1={cx} x2={cx} y1={cy - r} y2={cy + r} />
      </g>
      <polyline points={wave.map(([x, y]) => `${x + cx + r + 30},${y}`).join(" ")} fill="none" stroke="var(--blue)" strokeWidth="3" strokeLinecap="round" />
      <line x1={cx} y1={cy} x2={cx + r * Math.cos(a)} y2={cy + r * Math.sin(a)} stroke="var(--gold)" strokeWidth="3" />
      <line x1={cx + r * Math.cos(a)} x2={cx + r + 30} y1={cy + r * Math.sin(a)} y2={cy + r * Math.sin(a)} stroke="var(--gold)" strokeDasharray="4 5" />
      <Spark x={cx + r * Math.cos(a)} y={cy + r * Math.sin(a)} r={17} />
      <circle cx={cx + r + 30} cy={cy + r * Math.sin(a)} r="5" fill="var(--gold)" />
      <circle cx={cx - 202 * Math.cos(0.5)} cy={cy + 202 * Math.sin(0.5)} r="9" fill="var(--green)" />
      <circle cx={cx - 246 * Math.cos(0.75)} cy={cy - 246 * Math.sin(0.75)} r="6" fill="var(--purple)" />
      <circle cx={cx - 298 * Math.cos(0.1)} cy={cy + 298 * Math.sin(0.1)} r="13" fill="var(--gold)" />
    </svg>
  );
}

const ridge = (seed: number, height: number) => (x: number) =>
  height * (0.5 + 0.3 * Math.sin((x / 1440) * TAU * (1 + (seed % 2) * 0.5) + seed * 1.9) + 0.2 * Math.sin((x / 1440) * TAU * 2.5 + seed * 2.7));

/** A moon over hills that are graphs. */
function Hills() {
  const layers = [
    { top: 150, height: 120, fill: "#2C2850" },
    { top: 210, height: 110, fill: "#3D3468" },
    { top: 275, height: 95, fill: "#57457F" },
  ];
  return (
    <svg className="hero-art" viewBox="0 0 1440 400" preserveAspectRatio="xMidYMin slice" aria-hidden="true">
      <Stars count={90} width={1440} height={230} />
      <circle cx="1080" cy="120" r="74" fill="var(--yellow)" opacity="0.1" />
      <circle cx="1080" cy="120" r="52" fill="var(--yellow)" />
      <path d="M1080 68a52 52 0 0 1 0 104a74 74 0 0 0 0-104z" fill="var(--gold)" opacity="0.5" />
      <Spark x={890} y={72} r={13} />
      <Spark x={1270} y={96} r={9} color="var(--blue)" />
      {layers.map(({ top, height, fill }, i) => {
        const y = (x: number) => top + ridge(i, height)(x);
        return (
          <g key={fill}>
            <polygon points={`0,400 ${line(0, 1440, 12, y)} 1440,400`} fill={fill} />
            <polyline points={line(0, 1440, 12, y)} fill="none" stroke={["var(--purple)", "var(--blue)", "var(--gold)"][i]} strokeWidth="2.5" opacity={0.45 + i * 0.25} />
          </g>
        );
      })}
    </svg>
  );
}

/** The curved top edge of a topic's band. */
export function HillEdge({ seed }: { seed: number }) {
  const y = ridge(seed + 3, 46);
  return (
    <svg className="hill-edge" viewBox="0 0 1440 50" preserveAspectRatio="none" aria-hidden="true">
      <polygon points={`0,51 ${line(0, 1440, 12, y)} 1440,51`} />
    </svg>
  );
}

/** Tiles clicking together: a square of x + 2. */
function Blocks() {
  const x = 104;
  const u = 40;
  const at = (n: number) => (n === 0 ? 0 : x + 8 + (n - 1) * (u + 8));
  const size = (n: number) => (n === 0 ? x : u);
  return (
    <svg className="hero-art" viewBox="0 0 330 240" aria-hidden="true">
      {[0, 1, 2].flatMap((row) =>
        [0, 1, 2].map((col) => {
          const color = row + col === 0 ? "--blue" : row === 0 || col === 0 ? "--green" : "--yellow";
          const loose = row === 2 && col === 2;
          return (
            <g key={`${row}${col}`} transform={`translate(${30 + at(col) + (loose ? 42 : 0)} ${10 + at(row) - (loose ? 4 : 0)}) rotate(${loose ? 16 : 0} 20 20)`}>
              <rect y="6" width={size(col)} height={size(row)} rx="10" fill={`color-mix(in srgb, var(${color}) 50%, var(--bg))`} />
              <rect width={size(col)} height={size(row)} rx="10" fill={`var(${color})`} />
            </g>
          );
        }),
      )}
      <Spark x={300} y={96} r={14} color="var(--purple)" />
      <Spark x={14} y={222} r={8} />
    </svg>
  );
}

/** A quick pencil sketch of a parabola. */
function Doodle() {
  return (
    <svg className="hero-art" viewBox="0 0 330 150" fill="none" strokeLinecap="round" aria-hidden="true">
      <path d="M20 122C90 119 200 125 312 120M301 113L313 120L302 128M166 146C164 100 168 60 165 8M158 19L165 7L173 18" stroke="var(--fg-dim)" strokeWidth="2" />
      <path d="M86 14C112 96 138 121 167 121C196 120 222 92 246 12" stroke="var(--purple)" strokeWidth="4" />
      <path d="M170 128L262 36" stroke="var(--gold)" strokeWidth="3" strokeDasharray="1 8" />
      <Spark x={217} y={82} r={15} />
      <path d="M233 88C262 104 280 92 288 76M279 78L289 74L291 85" stroke="var(--green)" strokeWidth="2.5" />
    </svg>
  );
}

/** Lines joining the round pictures of each topic, like stars. Measured, so it follows however they wrap. */
export function Constellations({ shown }: { shown: string }) {
  const svg = useRef<SVGSVGElement>(null);
  const [lines, setLines] = useState<{ a: number[]; b: number[] }[]>([]);
  useLayoutEffect(() => {
    const grid = svg.current!.parentElement!;
    const measure = () => {
      const box = grid.getBoundingClientRect();
      setLines(
        [...grid.querySelectorAll("[data-topic]")].flatMap((topic) => {
          const spots = [...topic.querySelectorAll(".activity-picture")].map((el) => {
            const r = el.getBoundingClientRect();
            return [r.x + r.width / 2 - box.x, r.y + r.height / 2 - box.y];
          });
          return spots.slice(1).flatMap((b, i) => (Math.abs(b[1] - spots[i][1]) < 80 ? [{ a: spots[i], b }] : []));
        }),
      );
    };
    const watch = new ResizeObserver(measure);
    watch.observe(grid);
    return () => watch.disconnect();
  }, [shown]);
  return (
    <svg ref={svg} className="constellations" aria-hidden="true">
      {lines.map(({ a, b }, i) => (
        <line key={i} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} />
      ))}
    </svg>
  );
}

/** The chosen activity, large. The list beside it has the links, so this is only a picture. */
export function Preview({ meta }: { meta: VisualizationMeta }) {
  const thumbnail = getThumbnail(meta.id);
  return (
    <div className="home-preview" aria-hidden="true">
      <div className="home-preview-picture">{thumbnail && <Thumbnail key={meta.id} thumbnail={thumbnail} />}</div>
      <p className="home-preview-title">{meta.title}</p>
      <p>{meta.description}</p>
    </div>
  );
}
