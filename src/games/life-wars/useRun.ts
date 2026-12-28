/** The run, worked out from what was planted, and which generation of it to show. */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { play } from "../../components/fx";
import { packZone, run, WILD, type Board } from "../../core/life";
import { colorsOf, EMPTY, FIRST, plant } from "./layout";
import { generationAt, runMs } from "./show";
import type { Common } from "./views";

/** Every generation of this round, or just the wild cells while placements are still secret. */
export function useFrames(view: Common): Board[] {
  const { cols, rows, places, wild, planted, generations, roster } = view;
  // Views are new objects every time, so go by what's in them.
  const key = JSON.stringify([cols, rows, places, wild, planted, generations]);
  return useMemo(() => {
    const start = plant({ cols, rows, places, wild, planted: planted ?? places.map(() => packZone([])) });
    return planted
      ? run(
          start,
          colorsOf(places, (seat) => roster[seat][1]),
          generations,
        )
      : [start];
  }, [key]); // oxlint-disable-line react-hooks/exhaustive-deps
}

/** The group of a cell on the shared board. */
export const groupIn = (view: Pick<Common, "places" | "roster">) => (cell: number) => {
  const seat = cell === WILD ? EMPTY : view.places[cell - FIRST];
  return seat === EMPTY ? null : view.roster[seat][1];
};

export interface Counts {
  groups: number[];
  /** By place in the grid. */
  places: number[];
}

/** How many cells each group and each place hold. */
export function countsIn(view: Pick<Common, "places" | "roster" | "groups">, { cells }: Board): Counts {
  const places = view.places.map(() => 0);
  for (const v of cells) if (v >= FIRST) places[v - FIRST]++;
  const groups = view.groups.map(() => 0);
  places.forEach((n, p) => {
    if (view.places[p] !== EMPTY) groups[view.roster[view.places[p]][1]] += n;
  });
  return { groups, places };
}

/** With less movement asked for, only these generations are shown: the start, a few on the way, and the end. */
const STILLS = 5;

/** The generation showing during the run. It starts over for each new `key`. */
export function useLiveGeneration(
  { phase, round, generations }: Pick<Common, "phase" | "round" | "generations">,
  { remaining, paused, calm }: { remaining?: () => number | null; paused: boolean; calm: boolean },
): number {
  const [at, setAt] = useState({ round, generation: 0 });
  const running = phase === "run";
  const generation = at.round === round ? at.generation : 0;
  const source = useRef({ remaining, paused });
  useEffect(() => {
    source.current = { remaining, paused };
  });
  useEffect(() => {
    if (!running) return;
    const total = runMs(generations);
    let ran = 0;
    let last = performance.now();
    const look = () => {
      // From the host's timer if there is one, or counted here, stopping for a pause.
      const now = performance.now();
      if (!source.current.paused) ran += now - last;
      last = now;
      const left = source.current.remaining?.() ?? null;
      const g = generationAt(left === null ? ran : total - left, generations);
      const every = generations / STILLS;
      const shown = calm ? Math.floor(g / every) * every : g;
      setAt((a) => (a.round === round && a.generation === shown ? a : { round, generation: shown }));
    };
    look();
    const t = setInterval(look, 40);
    return () => clearInterval(t);
  }, [running, round, generations, calm]);
  useEffect(() => {
    if (!running) return;
    if (generation === generations) play("ding");
    else if (generation > 0) play("tick");
  }, [running, generation, generations]);
  return running ? generation : generations;
}

/** Milliseconds for each generation when someone plays a run again. */
const REPLAY_MS = 200;

export interface Playback {
  generation: number;
  playing: boolean;
  go: (generation: number) => void;
  /** Plays from here, or from the start if it's at the end. */
  toggle: () => void;
}

/** A run to look through: play it, step through it, or drag to any generation. */
export function usePlayback(last: number, startAt: number, playNow = false): Playback {
  const [generation, setGeneration] = useState(startAt);
  const [asked, setPlaying] = useState(playNow);
  const playing = asked && generation < last;
  const at = useRef(generation);
  useEffect(() => {
    at.current = generation;
  });
  useEffect(() => {
    if (!playing) return;
    const t = setInterval(() => setGeneration((g) => Math.min(last, g + 1)), REPLAY_MS);
    return () => clearInterval(t);
  }, [playing, last]);
  const go = useCallback(
    (g: number) => {
      setPlaying(false);
      setGeneration(Math.max(0, Math.min(last, g)));
    },
    [last],
  );
  const toggle = useCallback(() => {
    if (playing) return setPlaying(false);
    if (at.current >= last) setGeneration(0);
    setPlaying(true);
  }, [playing, last]);
  return { generation, playing, go, toggle };
}
