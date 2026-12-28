import { Board, clipLine, useBoardPixels } from "../../components/board";
import type { Direction } from "../../core/math";
import { C } from "../../theme/colors";
import { barrageLength, FLIGHT, passes, startOf } from "./barrage";
import { Banner, Burst, Salvo, Sea, timing, Warship } from "./fx";
import { SIZE, type Point, type Target } from "./board";
import { lookOf } from "./identity";
import type { HostView } from "./classic";

interface Props {
  view: HostView;
  /** Whose board this is, to ring their base. */
  me?: string;
  /** This student's own line while they aim. */
  aim?: Direction | null;
  /** During the replay, show only this player's line brightly. */
  focus?: string | null;
}

/** How long the reveal takes, in seconds. */
export const classicRevealTime = (view: HostView) => barrageLength(view.shots.length);

/** The battlefield: bases, targets, and either one student's own aim or everyone's revealed lines. */
export function SniperBoard({ view, me, aim, focus }: Props) {
  const { players, targets, shots, phase } = view;
  const mine = players.find((p) => p.id === me);
  const baseOf = (id: string) => players.find((p) => p.id === id)?.base;
  /** When a shot reaches a target. */
  const lands = (s: HostView["shots"][number], t: Target) => {
    const base = baseOf(s.id);
    return startOf(shots.indexOf(s), shots.length) + (base ? FLIGHT * passes(base, t.at, clipLine(base, s, SIZE)) : 0);
  };
  return (
    <Board size={SIZE} label={describe(view)}>
      <Sea size={SIZE} />
      {aim && mine?.base && <Aim base={mine.base} d={aim} slot={mine.slot} />}
      {shots.map((s) => {
        const p = players.find((x) => x.id === s.id);
        if (!p?.base) return null;
        return (
          <g key={`${view.round}-${s.id}`} opacity={focus && focus !== s.id ? 0.15 : 1}>
            <Salvo from={p.base} d={s} size={SIZE} slot={p.slot} at={startOf(shots.indexOf(s), shots.length)} />
          </g>
        );
      })}
      {targets.map((t, i) => {
        const winner = shots.find((s) => s.won.includes(i));
        const slot = winner && players.find((p) => p.id === winner.id)?.slot;
        return (
          <TargetMark
            key={`${view.round}-${phase === "aim"}-${i}`}
            target={t}
            wonBy={slot}
            destroyed={shots.some((s) => s.lost.includes(i))}
            // A shared target goes when the last of its shots arrives.
            when={Math.max(0, ...shots.filter((s) => s.won.includes(i) || s.lost.includes(i)).map((s) => lands(s, t)))}
          />
        );
      })}
      {players.map(
        (p) =>
          p.base && <Base key={p.id} at={p.base} slot={p.slot} mine={p.id === me} aim={p.id === me ? aim : null} />,
      )}
      {shots.length > 0 && <Banner when={0}>Fire!</Banner>}
    </Board>
  );
}

function describe({ players, targets, shots }: HostView): string {
  const at = ([x, y]: Point) => `(${x}, ${y})`;
  const bases = players.flatMap((p) => (p.base ? `${p.name} at ${at(p.base)}` : []));
  const fate = (i: number) =>
    shots.some((s) => s.lost.includes(i)) ? " destroyed" : shots.some((s) => s.won.includes(i)) ? " hit" : "";
  const marks = targets.map((t, i) => `${at(t.at)}${t.value === 2 ? " golden" : ""}${fate(i)}`);
  return `Board. Bases: ${bases.join(", ")}. Targets: ${marks.join(", ")}.`;
}

/** 1 to draw the rise and run going right, or -1 to draw them going left because they'd fall off the board. */
export function stepSide(base: Point, d: Direction, edge: number): 1 | -1 {
  const fits = (k: number) => Math.abs(base[0] + k * d.run) <= edge && Math.abs(base[1] + k * d.rise) <= edge;
  return fits(1) || !fits(-1) ? 1 : -1;
}

/** The preview: the whole line, and one step of rise and run from the base. */
export function Aim({
  base,
  d,
  slot,
  size: edge = SIZE,
}: {
  base: Point;
  d: Direction;
  slot: number | null;
  size?: number;
}) {
  const { at, unit } = useBoardPixels();
  const [a, b] = clipLine(base, d, edge).map(([x, y]) => at(x, y));
  const k = stepSide(base, d, edge);
  const start = at(...base);
  const corner = at(base[0] + k * d.run, base[1]);
  const end = at(base[0] + k * d.run, base[1] + k * d.rise);
  const size = Math.max(12, unit * 0.62);
  return (
    <g>
      <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={lookOf(slot).color} strokeWidth={3} />
      {d.run > 0 && d.rise !== 0 && (
        <g stroke={C.YELLOW} strokeWidth={2.5} strokeDasharray="5 6" fill="none">
          <polyline points={`${start} ${corner} ${end}`} />
        </g>
      )}
      {d.run > 0 && d.rise !== 0 && (
        <g className="ss-step" fontSize={size} textAnchor="middle" dominantBaseline="central">
          <text x={(start[0] + corner[0]) / 2} y={corner[1] + (k * d.rise > 0 ? 1 : -1) * size * 0.8}>
            {d.run}
          </text>
          <text x={corner[0] + k * size * 0.8} y={(corner[1] + end[1]) / 2}>
            {Math.abs(d.rise)}
          </text>
        </g>
      )}
    </g>
  );
}

export function Base({
  at: p,
  slot,
  mine,
  aim,
}: {
  at: Point;
  slot: number | null;
  mine: boolean;
  /** Turns the guns. */
  aim?: Direction | null;
}) {
  const { at, unit } = useBoardPixels();
  const [x, y] = at(...p);
  return (
    <g>
      {mine && <circle cx={x} cy={y} r={unit * 1.12} fill="none" stroke={C.YELLOW} strokeWidth={2.5} />}
      <g transform={`translate(${x} ${y}) scale(${unit})`}>
        <Warship slot={slot} aim={aim} />
      </g>
    </g>
  );
}

const STAR = Array.from({ length: 10 }, (_, i) => {
  const r = i % 2 ? 0.52 : 1.15;
  const a = (i * Math.PI) / 5 - Math.PI / 2;
  return `${(r * Math.cos(a)).toFixed(3)},${(r * Math.sin(a)).toFixed(3)}`;
}).join(" ");

/** Ordinary targets are rings; golden ones are stars marked 2. After the reveal: the winner's color, or crossed out. */
function TargetMark({
  target,
  wonBy,
  destroyed,
  when,
}: {
  target: Target;
  wonBy?: number | null;
  destroyed: boolean;
  /** Seconds until it's hit. */
  when: number;
}) {
  const { at, unit } = useBoardPixels();
  const [x, y] = at(...target.at);
  const r = unit * 0.36;
  const won = wonBy !== undefined;
  const golden = target.value === 2;
  return (
    <>
      <g transform={`translate(${x} ${y})`} style={timing(when)}>
        <g className={destroyed ? "ss-destroyed" : undefined}>
          {golden ? (
            <>
              <polygon
                points={STAR}
                transform={`scale(${r * 1.35})`}
                fill={C.YELLOW}
                stroke="var(--bg)"
                strokeWidth={0.12}
              />
              <text className="ss-two" fontSize={r * 1.25} textAnchor="middle" dominantBaseline="central">
                2
              </text>
            </>
          ) : (
            <>
              <circle r={r} fill="var(--bg)" stroke={C.WHITE} strokeWidth={2.5} />
              <circle r={r * 0.35} fill={C.WHITE} />
            </>
          )}
        </g>
        {won && <circle className="ss-late" r={r * 1.75} fill="none" stroke={lookOf(wonBy).color} strokeWidth={4} />}
        {destroyed && (
          <path className="ss-late ss-cross" d={`M${-r} ${-r}L${r} ${r}M${r} ${-r}L${-r} ${r}`} strokeWidth={5} />
        )}
        {won && (
          <text className="ss-fx ss-score" y={-r * 2} fontSize={unit * 1.3} textAnchor="middle">
            +{target.value}
          </text>
        )}
      </g>
      {(won || destroyed) && <Burst at={target.at} when={when} color={won ? lookOf(wonBy).color : undefined} />}
    </>
  );
}
