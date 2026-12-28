import { useEffect, useMemo, useState } from "react";
import type { StageViewport } from "../../components/stage3d";
import { axesOf, type Bounds, cellToWorld, directionToWorld, type Vec3 } from "../../core/engine3d";
import { type BoardMap, type Direction, floorOf, type Move } from "./board";
import type { Trace } from "./pod";
import { buildTurnTimeline } from "./reveal";
import { placeAfter } from "./resolve";
import { lookOf, podScene } from "./scene";
import type { PlayerView, PodInfo, PodNow } from "./views";

/** Turned a little, so three sides of every block show. Under 45°, so north is still the way up the screen. */
const YAW = 14;
const ANGLED = { projection: "perspective", yaw: YAW, pitch: 54, fov: 20 } as const;
const CINEMA = { ...ANGLED, pitch: 48, fov: 28, transition: 1.6 } as const;

/** Room for a standing block on every tile. The empty corners of the map don't count, so the board fills its panel. */
const fitOf = (map: BoardMap): Bounds[] =>
  floorOf(map).map((c) => {
    const [x, , z] = cellToWorld(c);
    return { min: [x - 0.5, 0, z - 0.5], max: [x + 0.5, 2, z + 0.5] };
  });

const { right, up } = axesOf(ANGLED);
/** How far to turn an arrow on a button, in degrees clockwise, so it points the way that roll goes on the screen. */
export function turnOf(d: Direction): number {
  const [x, , z] = directionToWorld(d);
  const across = (axis: Vec3) => axis[0] * x + axis[2] * z;
  const flat = { north: 0, east: 90, south: 180, west: 270 }[d];
  return Math.round(((Math.atan2(across(right), across(up)) * 180) / Math.PI - flat + 540) % 360) - 180;
}

const NONE: readonly Move[] = [];

/** A pod's scene and its last turn, as a viewport. A new turn plays its reveal once. */
export function usePodViewport(
  info: PodInfo,
  now: PodNow,
  last: Trace | null,
  {
    mine = null,
    plan = NONE,
    names = true,
    margin,
  }: { mine?: number | null; plan?: readonly Move[]; names?: boolean; margin?: number } = {},
): StageViewport {
  const key = `${info.level}:${info.id}:${last?.turn ?? 0}`;
  // One object per turn, so choosing a move doesn't replay the reveal.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const timeline = useMemo(() => (last ? buildTurnTimeline(last) : null), [key]);
  const fit = useMemo(() => fitOf(info.map), [info.map]);
  const scene = useMemo(
    () =>
      podScene({
        map: info.map,
        seats: info.seats.map((s, i) => ({ name: s.name, drone: s.player === null, at: now.seats[i].at })),
        last,
        mine,
        plan,
        names,
      }),
    [info, now, last, mine, plan, names],
  );
  // The championship is seen from lower down, with some depth, like a stage.
  const camera = { ...(info.championship ? CINEMA : ANGLED), fit, margin };
  return { id: `pod${info.id}`, scene, timeline, camera };
}

const HOLD_MS = 900;

/** A finished pod's best turns, over and over, as a small viewport. Null when there are none. */
export function useHighlights(
  best: PlayerView["best"],
): { viewport: StageViewport; onFinish(id: string): void } | null {
  const [play, setPlay] = useState({ n: 0, done: false });
  const count = best?.turns.length ?? 0;
  useEffect(() => {
    if (!play.done) return;
    const timer = setTimeout(() => setPlay(({ n }) => ({ n: n + 1, done: false })), HOLD_MS);
    return () => clearTimeout(timer);
  }, [play]);
  const turn = count ? best!.turns[play.n % count] : null;
  const key = best ? `${best.pod.level}:${best.pod.id}:${turn?.turn}:${play.n}` : "";
  const viewport = useMemo(
    () =>
      best && turn
        ? {
            id: "best",
            scene: podScene({
              map: best.pod.map,
              seats: best.pod.seats.map((s, i) => ({ name: s.name, drone: s.player === null, at: placeAfter(turn.steps[i]) })), // prettier-ignore
              last: turn,
              names: false,
            }),
            timeline: buildTurnTimeline(turn),
            camera: { ...ANGLED, fit: fitOf(best.pod.map) },
          }
        : null,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key],
  );
  return viewport && { viewport, onFinish: (id) => id === "best" && setPlay((p) => ({ ...p, done: true })) };
}

/** The shapes on the blocks, as text. */
export const SIGNS = ["●", "■", "✚", "◆"];
export function Seats({ pod, now }: { pod: PodInfo; now: PodNow }) {
  return (
    <ul className="bp-seats">
      {pod.seats.map((s, i) =>
        s.player === null ? null : (
          <li key={s.player}>
            <span style={{ color: lookOf(i).edge }}>{SIGNS[i]}</span> {s.name} <strong>{now.seats[i].points}</strong>
            {now.seats[i].ready && <span aria-label="ready"> ✓</span>}
            {now.seats[i].away && <span className="hint"> away</span>}
          </li>
        ),
      )}
    </ul>
  );
}
