import type { ReactNode } from "react";
import { Board, clipLine, useBoardPixels } from "../../../components/board";
import { lineText, type Direction } from "../../../core/math";
import { MANIM } from "../../../theme/colors";
import { equationOf, type Point } from "../board";
import { Chest } from "../Chest";
import { lookOf } from "../identity";
import { barrageLength, FLIGHT, OPENING, startOf, STORM_TIME } from "../barrage";
import {
  Banner,
  Bend,
  Burst,
  CoinsFly,
  Crosshairs,
  Peg,
  Pings,
  Rings,
  Salvo,
  Sea,
  SHIELD,
  SONAR,
  timing,
  Warship,
} from "../fx";
import { Aim, Base } from "../SniperBoard";
import { clueLine, driftOf, effectiveLine, stormAt, type PlacedLine, type StormEntry } from "./events";
import type { HostView, PlayerView } from "./game";
import { hintSpots, misses } from "./intel";
import { ABSORBED, REFLECTED, type PlanLine, type Sides } from "./rules";
import type { Claim } from "./treasure";
import { nameIn, STORM_TEXT } from "./text";

/** Older lines fade, so the newest volley stands out. */
const FADE = [0.8, 0.4, 0.26, 0.18, 0.12];

export interface Layers {
  /** Lines everyone can see. */
  everyone: boolean;
  /** This student's own lines and what they found. */
  mine: boolean;
}

interface Props {
  view: HostView;
  layers?: Layers;
  /** A public line to single out, as "x,y:rise,run". */
  focus?: string | null;
  /** Whose board this is. Their own older lines are left to `MyLines`, which says what they found. */
  me?: string;
  onPick?: (p: Point) => void;
  children?: ReactNode;
}

export const lineKey = (from: Point, { rise, run }: Direction) => `${String(from)}:${rise},${run}`;

/** This volley's fired lines, in the order they go off. Null outside the report. */
const salvos = (view: HostView) =>
  view.phase === "report"
    ? view.scorch.flatMap((s) => s.shots.filter((x) => x[0] === view.round).map((x) => lineKey(s.from, dirOf(x))))
    : [];
const dirOf = ([, rise, run]: readonly number[]): Direction => ({ rise, run });

/** The storm being replayed now, if there is one. */
const stormIn = (view: HostView) => (view.phase === "report" ? stormAt(view.storms, view.round) : null);
/** Seconds before the first shot: time to watch a storm at work. */
const stormTime = (view: HostView) => (stormIn(view) ? STORM_TIME : 0);

/** How long this step takes to show, in seconds. */
export const revealTime = (view: HostView) =>
  view.phase === "reveal" ? view.players.length * 0.35 + 0.5 : stormTime(view) + barrageLength(salvos(view).length);

/** Bases and public lines, plus each player's vaults once the game is over. Safe for the projector. */
export function FleetBoard({ view, layers = { everyone: true, mine: false }, focus, me, onPick, children }: Props) {
  const own = layers.mine ? String(view.players.find((p) => p.id === me)?.base) : null;
  const order = salvos(view);
  const showing = view.phase === "report";
  const storm = stormAt(view.storms, view.round);
  const wait = stormTime(view);
  const hits = view.scorch.flatMap((s) => s.shots).reduce((n, x) => n + (x[0] === view.round ? x[3] : 0), 0);
  const claims = showing ? view.claims.filter((c) => c[0] === view.round) : [];
  const drift = showing ? driftOf(storm) : null;
  const lines = view.scorch.flatMap((s) =>
    s.shots.flatMap((x, i) => {
      const d = dirOf(x);
      const fresh = showing && x[0] === view.round;
      if (!fresh && String(s.from) === own) return [];
      const now = clueLine(view, x[0], s.from, d);
      if (misses(now, view.size)) return [];
      const key = lineKey(s.from, d);
      const starts = wait + startOf(order.indexOf(key), order.length);
      return [{ id: `${key}-${i}`, key, now, d, fresh, starts, volley: x[0], hits: x[3], from: s.from, slot: s.slot }];
    }),
  );
  return (
    <Board size={view.size} onPick={onPick} label={describe(view)}>
      <Sea size={view.size} />
      {storm && (view.phase === "plan" || showing) && <StormMark storm={storm} size={view.size} />}
      {layers.everyone &&
        lines.map((l) => {
          const faded = FADE[Math.min(view.round - l.volley, FADE.length - 1)];
          const opacity = focus ? (focus === l.key && l.fresh ? 1 : 0.07) : faded;
          return (
            <g key={l.id} opacity={opacity}>
              {l.fresh ? (
                <>
                  {storm && <Bent from={l.from} d={l.d} now={l.now} storm={storm} slot={l.slot} size={view.size} />}
                  <Salvo from={l.now.from} d={l.now} size={view.size} slot={l.slot} at={l.starts} />
                </>
              ) : (
                // A drift carries old lines along, because it carried what they found.
                <Slide by={drift}>
                  <FullLine from={l.now.from} d={l.now} size={view.size} color={lookOf(l.slot).color} width={3} />
                </Slide>
              )}
            </g>
          );
        })}
      {view.phase !== "hide" && view.chests.map((c) => <Floating key={String(c.at)} at={c.at} value={c.value} />)}
      {claims.map((c) => (
        <Claimed key={`${c[1]},${c[2]}`} view={view} claim={c} />
      ))}
      {children}
      {/* After the lines, so none of them covers a peg. Older hits keep a small red peg. */}
      {layers.everyone &&
        lines.map((l) => {
          if (!l.fresh && !l.hits) return null;
          return (
            <g key={l.id} opacity={focus && !(l.fresh && focus === l.key) ? 0 : l.fresh ? 1 : 0.7}>
              <Peg
                at={labelSpot(l.now.from, l.now, view.size, 1)}
                hits={l.hits}
                small={!l.fresh}
                when={l.fresh ? l.starts + FLIGHT : undefined}
              />
            </g>
          );
        })}
      {view.players.map((p, i) =>
        p.vaults?.map((v) => (
          <Vault
            key={`${p.id}-${String(v)}`}
            at={v}
            slot={p.slot}
            when={view.phase === "reveal" ? 0.4 + i * 0.35 : undefined}
          />
        )),
      )}
      {showing && (
        <>
          {storm && <Banner when={0}>{STORM_TEXT[storm[1]].name}!</Banner>}
          <Banner when={wait}>{order.length ? "Fire!" : "All quiet"}</Banner>
          {order.length > 0 && (
            <Banner>
              {hits
                ? `${hits} ${hits === 1 ? "hit" : "hits"}!`
                : claims.some((c) => !c[5])
                  ? "Treasure!"
                  : claims.length
                    ? "Treasure sunk!"
                    : "All misses!"}
            </Banner>
          )}
        </>
      )}
    </Board>
  );
}

/** Treasure that anyone can fire for. */
function Floating({ at: p, value }: { at: Point; value: number }) {
  const { at, unit } = useBoardPixels();
  const [x, y] = at(...p);
  return (
    <g transform={`translate(${x} ${y}) scale(${unit * (value > 1 ? 0.62 : 0.5)})`}>
      <g className="ss-bob">
        <Chest value={value} />
      </g>
    </g>
  );
}

/** Treasure that was hit this volley. Its coins sail to whoever took it, or it goes down. */
function Claimed({ view, claim: [, x, y, value, slots, sunk] }: { view: HostView; claim: Claim }) {
  const takers = view.players.filter((p) => p.base && p.slot !== null && slots.includes(p.slot));
  return (
    <>
      <g className="ss-destroyed ss-gone">
        <Floating at={[x, y]} value={value} />
      </g>
      <Burst at={[x, y]} color={sunk ? SONAR : MANIM.GOLD_B} />
      {!sunk &&
        takers.map((p) => <CoinsFly key={p.id} from={[x, y]} to={p.base!} count={Math.ceil(value / takers.length)} />)}
    </>
  );
}

/**
 * Chosen against effective. The chosen line stays as a dashed ghost while a copy of it bends into the line that
 * fires. A drift bends nothing, but the water under each shot came from somewhere else, so that line slides in.
 */
function Bent({
  from,
  d,
  now,
  storm,
  slot,
  size,
}: {
  from: Point;
  d: Direction;
  now: PlacedLine;
  storm: StormEntry;
  slot: number | null;
  size: number;
}) {
  const drift = driftOf(storm);
  const start: Point = drift ? [from[0] - drift[0], from[1] - drift[1]] : from;
  const { color } = lookOf(slot);
  if (misses({ from: start, ...d }, size)) return null;
  return (
    <>
      <g opacity={0.5}>
        <FullLine from={start} d={d} size={size} color={color} width={2} dashed />
      </g>
      <Bend storm={storm} when={OPENING}>
        <FullLine from={start} d={d} size={size} color="var(--fg)" width={4} />
        {!drift && <Ghost at={from} slot={slot} />}
      </Bend>
      {!drift && (
        <g className="ss-late" style={timing(STORM_TIME - 0.2)}>
          <Ghost at={now.from} slot={slot} />
        </g>
      )}
    </>
  );
}

/** Where a storm makes a ship seem to be. */
function Ghost({ at: p, slot }: { at: Point; slot: number | null }) {
  const { at, unit } = useBoardPixels();
  const [x, y] = at(...p);
  return (
    <g transform={`translate(${x} ${y}) scale(${unit})`} opacity={0.6}>
      <Warship slot={slot} />
    </g>
  );
}

/** Things that a drift, or a move, has carried to where they are now. */
function Slide({ by, children }: { by: Point | null; children: ReactNode }) {
  const { unit } = useBoardPixels();
  if (!by || (!by[0] && !by[1])) return children;
  return (
    <g className="ss-slide" style={timing(OPENING, -by[0] * unit, by[1] * unit)}>
      {children}
    </g>
  );
}

/** The storm itself: the line it reflects across, or arrows for the way it drifts. */
function StormMark({ storm, size }: { storm: StormEntry; size: number }) {
  const { at, unit } = useBoardPixels();
  const drift = driftOf(storm);
  if (!drift) {
    const [a, b]: [Point, Point] =
      storm[1] === "mirror"
        ? [
            [0, -size],
            [0, size],
          ]
        : [
            [-size, -size],
            [size, size],
          ];
    const [[x1, y1], [x2, y2]] = [at(...a), at(...b)];
    return <line className="ss-axis" x1={x1} y1={y1} x2={x2} y2={y2} stroke={STORM_COLOR} strokeWidth={5} />;
  }
  const spots = [-0.66, 0, 0.66].flatMap((i) => [-0.66, 0, 0.66].map((j) => [i * size, j * size]));
  return (
    <g opacity={0.55}>
      {spots.map(([x, y]) => (
        <Arrow key={`${x},${y}`} from={[x - drift[0] / 2, y - drift[1] / 2]} by={drift} width={unit * 0.14} />
      ))}
    </g>
  );
}

const STORM_COLOR = MANIM.PURPLE_A;

function Arrow({
  from,
  by,
  width,
  color = STORM_COLOR,
}: {
  from: [number, number];
  by: Point;
  width: number;
  color?: string;
}) {
  const { at, unit } = useBoardPixels();
  const [x1, y1] = at(...from);
  const [x2, y2] = at(from[0] + by[0], from[1] + by[1]);
  const angle = (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI;
  const head = unit * 0.4;
  return (
    <g>
      <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={color} strokeWidth={width} />
      <polyline
        transform={`translate(${x2} ${y2}) rotate(${angle})`}
        points={`${-head},${-head * 0.7} 0,0 ${-head},${head * 0.7}`}
        fill="none"
        stroke={color}
        strokeWidth={width}
      />
    </g>
  );
}

/** A planned move, or where a drift will take a vault. */
export function Route({ from, by }: { from: Point; by: Point }) {
  const { at, unit } = useBoardPixels();
  const [x, y] = at(from[0] + by[0], from[1] + by[1]);
  return (
    <g>
      <Arrow from={from} by={by} width={unit * 0.16} color={MANIM.GOLD_B} />
      <circle cx={x} cy={y} r={unit * 0.65} fill="none" stroke={MANIM.GOLD_B} strokeWidth={2.5} strokeDasharray="5 5" />
    </g>
  );
}

/** A shield over a vault: a short bar with the slope it was given. */
export function ShieldMark({ at: p, d }: { at: Point; d: Direction }) {
  const { at, unit } = useBoardPixels();
  const [x, y] = at(...p);
  const k = unit / Math.hypot(d.run, d.rise);
  const [dx, dy] = [d.run * k * 1.25, -d.rise * k * 1.25];
  return (
    <g strokeLinecap="round">
      <line x1={x - dx} y1={y - dy} x2={x + dx} y2={y + dy} stroke="var(--bg)" strokeWidth={unit * 0.42} />
      <line x1={x - dx} y1={y - dy} x2={x + dx} y2={y + dy} stroke={SHIELD} strokeWidth={unit * 0.24} />
    </g>
  );
}

/** One line to look at, from the planning tools. */
export function ToolLine({ line, size, color }: { line: PlacedLine; size: number; color: string }) {
  if (misses(line, size)) return null;
  return <FullLine from={line.from} d={line} size={size} color={color} width={4} dashed />;
}

function describe({ players, scorch, chests, phase }: HostView): string {
  const bases = players.flatMap((p) => (p.base ? [`${p.name} at (${p.base.join(", ")})`] : []));
  const lines = scorch.reduce((n, s) => n + s.shots.length, 0);
  const treasure =
    phase !== "hide" && chests.length
      ? ` Floating treasure: ${chests.map((c) => `${c.value} at (${c.at.join(", ")})`).join(", ")}.`
      : "";
  return `Board. Bases: ${bases.join(", ")}. ${lines} lines fired so far.${treasure}`;
}

/** Bases go on last, so lines never cover them. */
export const Bases = ({ view, me, aim }: { view: HostView; me?: string; aim?: Direction }) =>
  view.players.map(
    (p) => p.base && <Base key={p.id} at={p.base} slot={p.slot} mine={p.id === me} aim={p.id === me ? aim : null} />,
  );

/** A whole line, in two halves that grow out from the base when animated. */
function FullLine({
  from,
  d,
  size,
  color,
  width,
  dashed,
}: {
  from: Point;
  d: Direction;
  size: number;
  color: string;
  width: number;
  dashed?: boolean;
}) {
  const { at } = useBoardPixels();
  const all = clipLine(from, d, size);
  // A line that has drifted can start from off the board. Then it's one piece, from edge to edge.
  const inside = from.every((c) => Math.abs(c) <= size);
  const [x, y] = at(...(inside ? from : all[0]));
  return (inside ? all : all.slice(1)).map(([ex, ey], i) => {
    const [x2, y2] = at(ex, ey);
    return (
      <line
        key={i}
        x1={x}
        y1={y}
        x2={x2}
        y2={y2}
        pathLength={dashed ? undefined : 1}
        stroke={color}
        strokeWidth={width}
        strokeDasharray={dashed ? "9 8" : undefined}
      />
    );
  });
}

/** Where to write on a line: toward its longer end, a little in from the edge. */
function labelSpot(base: Point, d: Direction, size: number, inset: number): [number, number] {
  const all = clipLine(base, d, size);
  const from = base.every((c) => Math.abs(c) <= size)
    ? base
    : ([0, 1].map((i) => (all[0][i] + all[1][i]) / 2) as [number, number]);
  const far = all
    .map((p) => ({ p, length: Math.hypot(p[0] - from[0], p[1] - from[1]) }))
    .reduce((a, b) => (a.length > b.length ? a : b));
  const t = Math.max(0.5, 1 - inset / far.length);
  return [from[0] + (far.p[0] - from[0]) * t, from[1] + (far.p[1] - from[1]) * t];
}

function Label({ at: p, text }: { at: [number, number]; text: string }) {
  const { at, unit } = useBoardPixels();
  const [x, y] = at(...p);
  const right = p[0] > 0;
  return (
    <text
      className="ss-label"
      x={x + (right ? -8 : 8)}
      y={y}
      fontSize={Math.max(13, unit * 0.6)}
      textAnchor={right ? "end" : "start"}
      dominantBaseline="central"
    >
      {text}
    </text>
  );
}

/** A chest. Your own are gold; at the end, everyone's carry their owner's color and shape. */
export function Vault({
  at: p,
  slot,
  when,
  drop = false,
  was,
}: {
  at: Point;
  /** Where it was before this volley, to slide it from there. */
  was?: Point;
  slot?: number | null;
  /** Pop up after this many seconds. */
  when?: number;
  /** Splash into the water, for a vault that was just hidden. */
  drop?: boolean;
}) {
  const { at, unit } = useBoardPixels();
  const [x, y] = at(...p);
  return (
    <g transform={`translate(${x} ${y})`}>
      {drop && <Rings x={0} y={0} r={unit * 1.4} at={0.25} color="#cdf1fa" count={3} />}
      <Slide by={was ? [p[0] - was[0], p[1] - was[1]] : null}>
        <g transform={`scale(${unit * 0.48})`}>
          <g className={drop ? "ss-drop" : when === undefined ? undefined : "ss-popin"} style={timing(when)}>
            <Chest slot={slot} />
          </g>
        </g>
      </Slide>
    </g>
  );
}

/** What a scan counted: above, on and below its line, written across it. */
function SideCounts({ at: p, d, on, sides }: { at: [number, number]; d: Direction; on: number; sides: Sides }) {
  const { at, unit } = useBoardPixels();
  const r = Math.max(8, unit * 0.36);
  const [x, y] = at(...p);
  // Square to the line, toward "above" (or left of a vertical line). Screen y points down.
  const k = (r * 2.3) / Math.hypot(d.run, d.rise);
  const [dx, dy] = [-d.rise * k, -d.run * k];
  return [sides[0], on, sides[1]].map((n, i) => (
    <g
      key={i}
      className={i === 1 ? "ss-side ss-on" : "ss-side"}
      transform={`translate(${x + dx * (1 - i)} ${y + dy * (1 - i)})`}
    >
      <circle r={r} />
      <text fontSize={r * 1.35} textAnchor="middle" dominantBaseline="central">
        {n}
      </text>
    </g>
  ));
}

/** The lines a student has tried: hits are solid and named, misses faint. Scans are dashed. */
export function MyLines({ view, me }: { view: PlayerView; me: string }) {
  const player = view.players.find((p) => p.id === me);
  if (!player?.base || !view.mine) return null;
  const base = player.base;
  // Try the same line twice and only the newest result matters. Storms can make two choices the same line.
  const newest = new Map(
    view.mine.log.map((e) => {
      const now = clueLine(view, e[0], base, { rise: e[2], run: e[3] });
      return [`${e[1]}:${lineText(equationOf(now.from, now))}`, { e, now }];
    }),
  );
  const storm = stormIn(view);
  return [...newest].map(([key, { e, now }]) => {
    if (misses(now, view.size)) return null;
    const [volley, kind] = e;
    const names =
      kind === "scan"
        ? e[4] && !e[5]
          ? ["scan: yes"]
          : []
        : [
            ...new Set(
              e[4]
                .filter((h) => volley >= (view.players.find((p) => p.id === h[0])?.since ?? Infinity))
                .map((h) => `${nameIn(view, h[0])}${h[2] >= ABSORBED ? " (shield)" : ""}`),
            ),
          ];
    const sides = kind === "scan" ? e[5] : undefined;
    const good = names.length > 0 || (kind === "scan" && e[4] > 0);
    // This volley's lines are already on the board for everyone, with their count.
    const fresh = view.phase === "report" && volley === view.round;
    if (!good && kind === "fire" && fresh) return null;
    const spot = labelSpot(now.from, now, view.size, fresh ? 3 : 1.6);
    const stolen = e[1] === "fire" ? e[4].reduce((n, h) => n + Math.max(0, h[1]), 0) : 0;
    return (
      <g key={key}>
        {fresh && kind === "scan" && storm && (
          <Bent from={base} d={{ rise: e[2], run: e[3] }} now={now} storm={storm} slot={player.slot} size={view.size} />
        )}
        {fresh && kind === "scan" && <Pings from={now.from} d={now} size={view.size} at={stormTime(view) + OPENING} />}
        {fresh && stolen > 0 && <CoinsFly from={spot} to={base} count={stolen} />}
        <g opacity={good || sides ? 1 : 0.22}>
          <Slide by={fresh ? null : driftOf(storm)}>
            <g className={fresh ? "ss-late" : undefined}>
              <g opacity={good ? 1 : sides ? 0.5 : undefined}>
                <FullLine
                  from={now.from}
                  d={now}
                  size={view.size}
                  color={lookOf(player.slot).color}
                  width={good ? 3 : 2}
                  dashed={kind === "scan"}
                />
              </g>
              {names.length > 0 && <Label at={spot} text={names.join(", ")} />}
              {sides && <SideCounts at={spot} d={now} on={e[4] as number} sides={sides} />}
            </g>
          </Slide>
        </g>
      </g>
    );
  });
}

/** What this student is about to do: lines already in the plan, and the one they're turning now. */
export function MyPlan({ view, me, plan, aim }: { view: PlayerView; me: string; plan: PlanLine[]; aim?: Direction }) {
  const player = view.players.find((p) => p.id === me);
  if (!player?.base) return null;
  const storm = stormAt(view.storms, view.round);
  const bends = view.preview && storm && !driftOf(storm);
  return (
    <>
      {plan.map((x) => (
        <Loaded key={`${x.kind}${x.rise},${x.run}`} from={player.base!} line={x} size={view.size} />
      ))}
      {aim && <Aim base={player.base} d={aim} slot={player.slot} size={view.size} />}
      {bends &&
        [...plan, ...(aim ? [aim] : [])].map((x, i) => {
          const to = effectiveLine(storm, player.base!, x);
          return (
            <g key={`bent-${i}`} opacity={0.75}>
              <FullLine from={to.from} d={to} size={view.size} color={STORM_COLOR} width={3} dashed />
              {i === 0 && <Ghost at={to.from} slot={player.slot} />}
            </g>
          );
        })}
    </>
  );
}

/** A line that's ready to go: crosshairs on a shot, sonar pulses on a scan. */
export function Loaded({
  from,
  line,
  size,
}: {
  from: Point;
  line: Direction & { kind?: PlanLine["kind"] };
  size: number;
}) {
  const scan = line.kind === "scan";
  return (
    <g>
      <g className={scan ? undefined : "ss-load"}>
        <FullLine from={from} d={line} size={size} color={scan ? SONAR : MANIM.YELLOW_D} width={3} dashed={scan} />
      </g>
      {scan ? (
        <Pings from={from} d={line} size={size} at={0} />
      ) : (
        <Crosshairs from={from} d={line} size={size} color={MANIM.YELLOW_D} />
      )}
    </g>
  );
}

/** The lines that hit this student's vaults, traced back to where they came from. Shielded ones cost nothing. */
export function KillLines({ view, me }: { view: PlayerView; me: string }) {
  const { at } = useBoardPixels();
  const { killcams, vaults, shield } = view.mine!;
  const storm = stormIn(view);
  const base = view.players.find((p) => p.id === me)?.base;
  const strikes = killcams.map((k) => {
    const through = k.lines.filter((l) => !l.stopped);
    return (
      <g key={`burst-${k.vault}`}>
        {through.length ? <Burst at={vaults[k.vault]} /> : <Burst at={vaults[k.vault]} color={SHIELD} />}
        {/* Burned coins go nowhere. Otherwise they sail off to whoever hit. */}
        {!k.burned &&
          through.map((l, i) => {
            const share = Math.floor(k.lost / through.length) + (i < k.lost % through.length ? 1 : 0);
            return <CoinsFly key={l.by} from={vaults[k.vault]} to={l.from} count={share} />;
          })}
        {base &&
          k.won &&
          k.lines
            .filter((l) => l.stopped === REFLECTED)
            .slice(0, 1)
            .map((l) => <CoinsFly key={`won-${l.by}`} from={l.from} to={base} count={k.won!} />)}
      </g>
    );
  });
  const traces = killcams.flatMap((k) =>
    k.lines.map((l) => {
      const path = effectiveLine(storm, l.from, l);
      const [x1, y1] = at(...vaults[k.vault]);
      const [x2, y2] = at(...path.from);
      return (
        <g key={`${k.vault}-${l.by}-${l.rise}-${l.run}`} className={l.stopped ? "ss-kill ss-stopped" : "ss-kill"}>
          <g opacity={0.45} className="ss-late">
            <FullLine from={path.from} d={path} size={view.size} color={l.stopped ? SHIELD : MANIM.RED_C} width={2} />
          </g>
          <line x1={x1} y1={y1} x2={x2} y2={y2} pathLength={1} strokeWidth={6} />
        </g>
      );
    }),
  );
  return (
    <>
      {traces}
      {shield && vaults.map((v) => <ShieldMark key={String(v)} at={v} d={shield} />)}
      {strikes}
    </>
  );
}

export function Pins({ pins }: { pins: Point[] }) {
  const { at, unit } = useBoardPixels();
  return pins.map((p) => {
    const [x, y] = at(...p);
    const r = Math.max(9, unit * 0.4);
    return (
      <g key={String(p)} className="ss-count" transform={`translate(${x} ${y})`}>
        <circle r={r} fill={MANIM.PURPLE_E} stroke="var(--fg)" strokeWidth={1.5} />
        <text fontSize={r * 1.4} textAnchor="middle" dominantBaseline="central">
          ?
        </text>
      </g>
    );
  });
}

/** With hints on: grid points where a hit line crosses another line that hit something. */
export function Hints({ view, me }: { view: PlayerView; me: string }) {
  const { at, unit } = useBoardPixels();
  return hintSpots(view, me).map(({ owner, at: p }) => {
    const [cx, cy] = at(...p);
    return (
      <circle
        key={`${owner}-${String(p)}`}
        className="ss-hint"
        cx={cx}
        cy={cy}
        r={unit * 0.6}
        fill="none"
        strokeWidth={3}
        strokeDasharray="4 4"
      />
    );
  });
}

/** Where the arrow keys are pointing. */
export function Cursor({ at: p }: { at: Point }) {
  const { at, unit } = useBoardPixels();
  const [x, y] = at(...p);
  const r = unit * 0.6;
  return <rect x={x - r} y={y - r} width={2 * r} height={2 * r} fill="none" stroke="var(--fg)" strokeWidth={2} />;
}
