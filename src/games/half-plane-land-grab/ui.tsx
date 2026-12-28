import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { boundaryIn, drawnPlane, useCameraView, type BoardCamera, type XY } from "../../components/board";
import { Tex } from "../../components/Tex";
import { useTween } from "../../core/animation";
import { toInequalityTex, toSystemTex, type Direction, type HalfPlane } from "../../core/math";
import { alpha, BOOM_COLOR, colorOf, FLOOD, shapeOf } from "./look";
import { BASIC, MAX_STEP, VERTICAL, type ZoneEvent } from "./map";
import type { Common } from "./views";

export const planesTex = (planes: readonly HalfPlane[]) =>
  planes.length === 1 ? toInequalityTex(planes[0]) : toSystemTex([...planes]);
export const plural = (n: number, what: string) => `${n} ${what}${n === 1 ? "" : "s"}`;

/** A player's shape in their group's color, as on their flag. */
export function Badge({ seat, group }: { seat: number; group: number }) {
  const { path, shape } = shapeOf(seat);
  return (
    <svg className="fx-avatar" viewBox="-1.25 -1.25 2.5 2.5" role="img" aria-label={shape}>
      <path d={path} fill={colorOf(group)} stroke="var(--bg)" strokeWidth={0.14} />
    </svg>
  );
}

export const hasTeams = (v: Pick<Common, "groups">) => v.groups.some((g) => g[3] !== undefined);
export const groupName = (v: Pick<Common, "groups" | "roster">, group: number) =>
  v.groups[group][3] ?? v.roster.find((r) => r[1] === group)?.[0] ?? "Open land";
export const seatsOf = (v: Pick<Common, "roster">, group: number) =>
  v.roster.flatMap((r, seat) => (r[1] === group ? [seat] : []));

export function GroupTag({ view, group }: { view: Pick<Common, "groups" | "roster">; group: number }) {
  const seats = seatsOf(view, group);
  return (
    <span className="lg-who">
      {hasTeams(view) ? (
        <i className="lg-swatch" style={{ background: colorOf(group) }} />
      ) : (
        <Badge seat={seats[0] ?? group} group={group} />
      )}
      {groupName(view, group)}
    </span>
  );
}

export function SeatTag({ view, seat }: { view: Pick<Common, "roster">; seat: number }) {
  const row = view.roster[seat];
  return (
    <span className="lg-who">
      <Badge seat={seat} group={row[1]} />
      {row[0]}
    </span>
  );
}

// ---------- On the map ----------

/** HTML that stays with a point on the map. */
export function Pinned({
  camera,
  at,
  className = "",
  children,
}: {
  camera: BoardCamera;
  at: XY;
  className?: string;
  children: ReactNode;
}) {
  useCameraView(camera);
  const [x, y] = camera.toPixels(at[0], at[1]);
  return (
    <div className={`lg-pinned ${className}`} style={{ transform: `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)` }}>
      {children}
    </div>
  );
}

/** Where a boundary's label fits: on the line, inside what the camera shows, away from the edges. */
function labelSpot(camera: BoardCamera, h: HalfPlane, along: number, near?: { center: XY; radius: number }): XY | null {
  const edge = camera.half + 0.5;
  const pad = 34;
  const [l, t] = camera.toBoard(pad * 3, pad);
  const [r, b] = camera.toBoard(camera.width - pad * 3, camera.height - pad);
  const lim = (n: number, a: number, z: number) => Math.max(a, Math.min(z, n));
  let [x0, x1, y0, y1] = [lim(l, -edge, edge), lim(r, -edge, edge), lim(b, -edge, edge), lim(t, -edge, edge)];
  if (near) {
    const { center: [cx, cy], radius } = near; // prettier-ignore
    [x0, x1] = [Math.max(x0, cx - radius), Math.min(x1, cx + radius)];
    [y0, y1] = [Math.max(y0, cy - radius), Math.min(y1, cy + radius)];
  }
  if (x0 >= x1 || y0 >= y1) return null;
  const line = boundaryIn([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], drawnPlane(h)); // prettier-ignore
  if (!line) return null;
  const [p, q] = line[0][0] + line[0][1] / 1e6 <= line[1][0] + line[1][1] / 1e6 ? line : [line[1], line[0]];
  return [p[0] + (q[0] - p[0]) * along, p[1] + (q[1] - p[1]) * along];
}

/** An inequality on a little glass panel, sitting on its own boundary. */
export function FenceChip({ camera, h, color, along = 0.85, near, tex }: {
  camera: BoardCamera;
  h: HalfPlane;
  color: string;
  along?: number;
  near?: { center: XY; radius: number };
  tex?: string;
}) {
  useCameraView(camera);
  const spot = labelSpot(camera, h, along, near);
  if (!spot) return null;
  return (
    <Pinned camera={camera} at={spot} className="lg-chip-at">
      <Chip color={color}>{tex ?? toInequalityTex(h)}</Chip>
    </Pinned>
  );
} // prettier-ignore

export const Chip = ({ color, children }: { color: string; children: string }) => (
  <span className="lg-chip" style={{ borderColor: color, boxShadow: `0 0 12px ${alpha(color, 0.35)}` }}>
    <Tex>{children}</Tex>
  </span>
);

export const zoneColor = (z: ZoneEvent) => (z.kind === "flood" ? FLOOD : BOOM_COLOR);
export const ZONE_WORDS = {
  flood: { title: "Flood", says: "Nothing here can be claimed this round" },
  boom: { title: "Boom", says: "Every point you win here is worth 2 more, for good" },
};

/** Sweeps across when a round's zone is announced, and stays as a caption. */
export function ZoneBanner({ zone }: { zone: ZoneEvent }) {
  const { title, says } = ZONE_WORDS[zone.kind];
  return (
    <div className={`lg-zone lg-${zone.kind}`} role="status">
      <strong>{title}</strong>
      <Tex>{planesTex(zone.planes)}</Tex>
      <span>{says}</span>
    </div>
  );
}

// ---------- Numbers ----------

/** Counts up to a number. */
export function Ticking({
  to,
  from = 0,
  seconds = 1,
  delay = 0,
  calm,
}: {
  to: number;
  from?: number;
  seconds?: number;
  delay?: number;
  calm: boolean;
}) {
  const [n, go, jump] = useTween(calm ? to : from, { duration: seconds });
  useEffect(() => {
    if (calm) return jump(to);
    const t = setTimeout(() => go(to), delay);
    return () => clearTimeout(t);
  }, [to, delay, calm, go, jump]);
  return <>{Math.round(n)}</>;
}

/** Biggest first, sliding past each other when the order changes. */
export function Leaderboard({ view, scores, gains, show = 12, me, calm }: {
  view: Pick<Common, "groups" | "roster">;
  scores: readonly number[];
  gains?: readonly number[];
  show?: number;
  me?: number;
  calm: boolean;
}) {
  const order = scores.map((_, g) => g).filter((g) => seatsOf(view, g).length).sort((a, b) => scores[b] - scores[a] || a - b);
  const top = order.slice(0, show);
  // A student always finds themselves, wherever they are.
  if (me !== undefined && order.includes(me) && !top.includes(me)) top[top.length - 1] = me;
  const most = Math.max(1, ...scores);
  const rank = (g: number) => 1 + scores.filter((n) => n > scores[g]).length;
  return (
    <ol className="lg-board" style={{ height: `${top.length * 2.25}rem` }}>
      {[...top].sort((a, b) => a - b).map((g) => (
        <li key={g} className={g === me ? "lg-me" : ""} style={{ transform: `translateY(${top.indexOf(g) * 2.25}rem)` }}>
          <i style={{ background: alpha(colorOf(g), 0.4), transform: `scaleX(${scores[g] / most})` }} />
          <b>{rank(g)}</b>
          <GroupTag view={view} group={g} />
          <span className="spacer" />
          {gains && gains[g] > 0 && <em>+{gains[g]}</em>}
          <strong><Ticking to={scores[g]} from={scores[g]} calm={calm} /></strong>
        </li>
      ))}
    </ol>
  );
} // prettier-ignore

export function Ready({ done: [n, of] }: { done: [number, number] }) {
  const r = 26;
  const round = 2 * Math.PI * r;
  return (
    <div className="lg-ready" role="status">
      <svg viewBox="-32 -32 64 64" aria-hidden="true">
        <circle r={r} fill="none" stroke="var(--border)" strokeWidth={6} />
        <circle r={r} fill="none" stroke="var(--green)" strokeWidth={6} strokeDasharray={round} strokeDashoffset={round * (1 - (of ? n / of : 0))} transform="rotate(-90)" />
      </svg>
      <span><strong>{n}</strong> of {of} locked in</span>
    </div>
  );
} // prettier-ignore

/** How big a claim is, from calm blue (tight) to gold (greedy), with last round's average marked. */
export function FenceMeter({ size, most, typical }: { size: number; most: number; typical: number | null }) {
  const part = Math.min(1, size / Math.max(1, most));
  return (
    <div className="lg-meter" role="meter" aria-label="Fence size" aria-valuemin={0} aria-valuemax={most} aria-valuenow={size}>
      <div className="lg-meter-names"><span>Tight</span><span>Fence size: {size}</span><span>Wide</span></div>
      <div className="lg-meter-bar">
        <i style={{ clipPath: `inset(0 ${100 - part * 100}% 0 0 round 99px)` }} />
        {typical !== null && <u style={{ left: `${Math.min(100, (100 * typical) / Math.max(1, most))}%` }} title={`Last round's average: ${typical}`} />}
      </div>
      {typical !== null && <p className="hint lg-extra">The white mark is last round's average, {typical}. Tighter fences win overlaps.</p>}
    </div>
  );
} // prettier-ignore

// ---------- Choosing a slope ----------

const clamp = (n: number, a: number, b: number) => Math.max(a, Math.min(b, n));
const signed = (n: number) => (n < 0 ? `−${-n}` : `${n}`);
const slopeTex = ({ rise, run }: Direction) => (run === 0 ? "|" : run === 1 ? `${rise}` : `${rise < 0 ? "-" : ""}\\tfrac{${Math.abs(rise)}}{${run}}`); // prettier-ignore

export function describeSlope({ rise, run }: Direction): string {
  if (run === 0) return "Straight up and down";
  if (rise === 0) return "Flat";
  return `${rise > 0 ? "Up" : "Down"} ${Math.abs(rise)}, right ${run}`;
}

export function Stepper({ label, value, min, max, off = false, step }: { label: string; value: number; min: number; max: number; off?: boolean; step: (by: 1 | -1) => void }) {
  return (
    <div className="lg-stepper" role="group" aria-label={label}>
      <span>{label}</span>
      <button aria-label={`${label}: one less`} disabled={off || value <= min} onClick={() => step(-1)}>−</button>
      <output>{signed(value)}</output>
      <button aria-label={`${label}: one more`} disabled={off || value >= max} onClick={() => step(1)}>+</button>
    </div>
  );
} // prettier-ignore

/** Eight easy slopes to press, or any rise and run once those are open. The arrow keys work too. */
export function SlopePicker({ dir, set, slopes, off }: { dir: Direction; set: (d: Direction) => void; slopes: "basic" | "full"; off: boolean }) {
  const slanted = useRef<Direction>(dir.run ? dir : { rise: 1, run: 1 });
  const choose = (d: Direction) => {
    if (d.run) slanted.current = d;
    set(d);
  };
  const vertical = dir.run === 0;
  const rise = (by: number) => !vertical && choose({ ...dir, rise: clamp(dir.rise + by, -MAX_STEP, MAX_STEP) + 0 });
  const run = (by: number) => !vertical && choose({ ...dir, run: clamp(dir.run + by, 1, MAX_STEP) });
  const basicAt = BASIC.findIndex((b) => b.rise === dir.rise && b.run === dir.run);
  const keys = useRef<(e: KeyboardEvent) => void>(() => {});
  useEffect(() => {
    keys.current = (e) => {
      const t = e.target as HTMLElement | null;
      if (off || e.ctrlKey || e.metaKey || e.altKey || t?.closest("input, select, textarea")) return;
      const up = { ArrowUp: 1, ArrowDown: -1 }[e.key];
      const across = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (!up && !across) return;
      e.preventDefault();
      if (slopes === "basic") choose(BASIC[(basicAt + (up ?? across ?? 0) + BASIC.length) % BASIC.length]);
      else if (up) rise(up);
      else run(across!);
    };
  });
  useEffect(() => {
    const on = (e: KeyboardEvent) => keys.current(e);
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, []);
  if (slopes === "basic")
    return (
      <div className="lg-slopes" role="group" aria-label="Slope">
        {BASIC.map((b, i) => (
          <button key={i} aria-pressed={i === basicAt} aria-label={b.run ? `Slope ${b.rise}${b.run > 1 ? `/${b.run}` : ""}` : "Vertical"} disabled={off} onClick={() => choose(b)}>
            <Tex>{slopeTex(b)}</Tex>
          </button>
        ))}
      </div>
    );
  return (
    <div className="lg-steps">
      <Stepper label="Rise" value={dir.rise} min={-MAX_STEP} max={MAX_STEP} off={off || vertical} step={rise} />
      <Stepper label="Run" value={dir.run} min={1} max={MAX_STEP} off={off || vertical} step={run} />
      <button aria-pressed={vertical} disabled={off} onClick={() => choose(vertical ? slanted.current : VERTICAL)}>
        Vertical line
      </button>
      <span className="hint">{describeSlope(dir)}</span>
    </div>
  );
} // prettier-ignore

/** Shows its children after a wait, for things that arrive one at a time. */
export const after = (seconds: number): CSSProperties => ({ animationDelay: `${seconds}s` });

/** Remembers a yes-or-no choice while the page is open. */
let patternsOn = false;
export function usePatterns(): [boolean, () => void] {
  const [on, setOn] = useState(patternsOn);
  return [on, () => setOn((patternsOn = !on))];
}
