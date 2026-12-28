import { useEffect, useMemo, useState } from "react";
import type { StageViewport } from "../../components/stage3d";
import type { Move } from "./board";
import type { Trace } from "./pod";
import { buildTurnTimeline } from "./reveal";
import { placeAfter } from "./resolve";
import { lookOf, podScene } from "./scene";
import type { PlayerView, PodInfo, PodNow } from "./views";

const CINEMA = { projection: "perspective", pitch: 50, fov: 30, transition: 1.6 } as const;

/** A pod's scene and its last turn, as a viewport. A new turn plays its reveal once. */
export function usePodViewport(
  info: PodInfo,
  now: PodNow,
  last: Trace | null,
  {
    mine = null,
    ghost = null,
    names = true,
    margin,
  }: { mine?: number | null; ghost?: Move | null; names?: boolean; margin?: number } = {},
): StageViewport {
  const key = `${info.level}:${info.id}:${last?.turn ?? 0}`;
  // One object per turn, so choosing a move doesn't replay the reveal.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const timeline = useMemo(() => (last ? buildTurnTimeline(last) : null), [key]);
  const scene = useMemo(
    () =>
      podScene({
        map: info.map,
        seats: info.seats.map((s, i) => ({ name: s.name, drone: s.player === null, at: now.seats[i].at })),
        last,
        mine,
        ghost,
        names,
      }),
    [info, now, last, mine, ghost, names],
  );
  // The championship is seen from lower down, with some depth, like a stage.
  const camera = { ...(info.championship && CINEMA), margin };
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
            {now.seats[i].locked && <span aria-label="locked in"> ✓</span>}
            {now.seats[i].away && <span className="hint"> away</span>}
          </li>
        ),
      )}
    </ul>
  );
}
