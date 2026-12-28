import { type Ease, ease } from "./easing";
import type { Burst, Shake } from "./effects";
import { compose, mix, type Quat, slerp, turn, type Vec3 } from "./math";
import { type Pose, rollAboutEdge } from "./roll";

/** What a timeline can change about an entity while it plays. The rest comes from the scene. */
export interface Override {
  position?: Vec3;
  quaternion?: Quat;
  scale?: Vec3;
  opacity?: number;
  emissive?: number;
  /** How much of a path is drawn, from 0 to 1, and how much of its start is already gone. */
  progress?: number;
  tail?: number;
}
export type Channel = keyof Override;

export interface Key<V> {
  /** Seconds after the track starts. */
  t: number;
  value: V;
  /** How to arrive here from the key before. Usually `smooth`. */
  ease?: Ease;
}

interface TrackBase {
  entity: string;
  start: number;
}
export type KeysTrack = {
  [K in Channel]: TrackBase & { type: "keys"; channel: K; keys: readonly Key<NonNullable<Override[K]>>[] };
}[Channel];
/** Moves an entity around a hinge, setting its position and quaternion together. */
export interface RollTrack extends TrackBase {
  type: "roll";
  duration: number;
  ease?: Ease;
  from: Pose;
  pivot: Vec3;
  axis: Vec3;
  angle: number;
}
/** Turns an entity in place by any angle, even several times around. */
export interface SpinTrack extends TrackBase {
  type: "spin";
  duration: number;
  ease?: Ease;
  from: Quat;
  axis: Vec3;
  angle: number;
}
export type Track = KeysTrack | RollTrack | SpinTrack;

/** A named moment, such as "bump". Nothing is drawn: it's for sounds and for telling the game. */
export interface Cue {
  name: string;
  t: number;
  data?: unknown;
}
/** A named stretch of time, for finding your way around a long timeline. */
export interface Beat {
  name: string;
  start: number;
  duration: number;
}
export type Effect = Burst | Shake;

/** Everything that happens, as plain data. Build one with the helpers below, then `sample` it at any time. */
export interface Timeline {
  duration: number;
  tracks: readonly Track[];
  cues: readonly Cue[];
  beats: readonly Beat[];
  effects: readonly Effect[];
}

export const trackEnd = (track: Track): number =>
  track.start + (track.type === "keys" ? (track.keys.at(-1)?.t ?? 0) : track.duration);

/** The biggest, or 0. Not `Math.max(...list)`, which fails on a very long list. */
const latest = <T>(list: readonly T[], end: (item: T) => number): number =>
  list.reduce((most, x) => Math.max(most, end(x)), 0);

/** Fills in what you leave out. Unless you say so, it lasts until its last track or cue. */
export function timeline(parts: Partial<Timeline>): Timeline {
  const { tracks = [], cues = [], beats = [], effects = [] } = parts;
  const duration =
    parts.duration ??
    Math.max(
      latest(tracks, trackEnd),
      latest(cues, (c) => c.t),
    );
  return { duration, tracks, cues, beats, effects };
}

export const wait = (duration: number): Timeline => timeline({ duration });
export const cue = (name: string, data?: unknown): Timeline =>
  timeline({ cues: [{ name, t: 0, ...(data !== undefined && { data }) }] });

/** Keyframes for one thing about one entity. */
export function keys<K extends Channel>(
  entity: string,
  channel: K,
  list: readonly Key<NonNullable<Override[K]>>[],
): Timeline {
  return timeline({ tracks: [{ type: "keys", entity, channel, start: 0, keys: list } as unknown as KeysTrack] });
}

export function delay(tl: Timeline, by: number): Timeline {
  if (by === 0) return tl;
  return {
    duration: tl.duration + by,
    tracks: tl.tracks.map((x) => ({ ...x, start: x.start + by })),
    cues: tl.cues.map((x) => ({ ...x, t: x.t + by })),
    beats: tl.beats.map((x) => ({ ...x, start: x.start + by })),
    effects: tl.effects.map((x) => ({ ...x, t: x.t + by })),
  };
}

/** All at once. Lasts as long as the longest. */
export function parallel(...list: Timeline[]): Timeline {
  return {
    duration: latest(list, (x) => x.duration),
    tracks: list.flatMap((x) => x.tracks),
    cues: list.flatMap((x) => x.cues),
    beats: list.flatMap((x) => x.beats),
    effects: list.flatMap((x) => x.effects),
  };
}

/** One after another. */
export function sequence(...list: Timeline[]): Timeline {
  let at = 0;
  const placed = list.map((x) => {
    const moved = delay(x, at);
    at += x.duration;
    return moved;
  });
  return { ...parallel(...placed), duration: at };
}

/** Names a stretch of a timeline. */
export const beat = (name: string, tl: Timeline): Timeline => ({
  ...tl,
  beats: [{ name, start: 0, duration: tl.duration }, ...tl.beats],
});

/** The same thing, `factor` times as long. */
export function stretch(tl: Timeline, factor: number): Timeline {
  return {
    duration: tl.duration * factor,
    tracks: tl.tracks.map((x) =>
      x.type === "keys"
        ? ({ ...x, start: x.start * factor, keys: x.keys.map((k) => ({ ...k, t: k.t * factor })) } as KeysTrack)
        : { ...x, start: x.start * factor, duration: x.duration * factor },
    ),
    cues: tl.cues.map((x) => ({ ...x, t: x.t * factor })),
    beats: tl.beats.map((x) => ({ ...x, start: x.start * factor, duration: x.duration * factor })),
    effects: tl.effects.map((x) => ({ ...x, t: x.t * factor, duration: x.duration * factor })),
  };
}

export const CALM_SPEED = 0.15;
/** For reduced motion: much shorter, with no shakes or particles. Every cue still fires. */
export const calmed = (tl: Timeline, scale = CALM_SPEED): Timeline => ({ ...stretch(tl, scale), effects: [] });

/** When the last particle or shake is over, which can be after the timeline itself. */
export const effectsEnd = (tl: Timeline): number =>
  Math.max(
    tl.duration,
    latest(tl.effects, (e) => e.t + e.duration),
  );

type Lane = { entity: string; channel: Channel; tracks: Track[] };
const lanes = new WeakMap<Timeline, Lane[]>();

/** Tracks grouped by what they change, each group in the order they start. Worked out once per timeline. */
function lanesOf(tl: Timeline): Lane[] {
  let list = lanes.get(tl);
  if (list) return list;
  const found = new Map<string, Lane>();
  const put = (channel: Channel, track: Track) => {
    const id = `${channel}:${track.entity}`;
    const lane = found.get(id);
    if (lane) lane.tracks.push(track);
    else found.set(id, { entity: track.entity, channel, tracks: [track] });
  };
  for (const track of tl.tracks) {
    if (track.type === "keys") put(track.channel, track);
    else put("quaternion", track);
    if (track.type === "roll") put("position", track);
  }
  list = [...found.values()];
  for (const lane of list) lane.tracks.sort((a, b) => a.start - b.start);
  lanes.set(tl, list);
  return list;
}

/** The last item that starts at or before `t`, or -1. The list is in order, and may be a whole game long. */
function lastBy<T>(list: readonly T[], t: number, start: (item: T) => number): number {
  let [low, high] = [0, list.length];
  while (low < high) {
    const middle = (low + high) >> 1;
    if (start(list[middle]) <= t) low = middle + 1;
    else high = middle;
  }
  return low - 1;
}

const progress = (t: number, duration: number) => (duration > 0 ? t / duration : t < 0 ? 0 : 1);

function keysAt(track: KeysTrack, t: number): Override[Channel] {
  const list = track.keys as readonly Key<number | Vec3 | Quat>[];
  if (!list.length) return undefined;
  const i = lastBy(list, t, (k) => k.t);
  if (i < 0) return list[0].value;
  const a = list[i];
  const b = list[i + 1];
  if (!b) return a.value;
  const p = ease(b.ease, progress(t - a.t, b.t - a.t));
  if (typeof a.value === "number") return a.value + ((b.value as number) - a.value) * p;
  if (track.channel === "quaternion") return slerp(a.value as Quat, b.value as Quat, p);
  return mix(a.value as Vec3, b.value as Vec3, p);
}

/**
 * Every entity's overrides at time `t`, and the cues fired by then, in order.
 *
 * The same `t` always gives the same answer. Before its first track starts an entity waits in that track's first
 * position, and after its last it stays in the last. If two tracks change the same thing, the one that started
 * later wins. So a scene can already hold the final state while its timeline shows how it got there.
 */
export const sample = (tl: Timeline, t: number): { overrides: Map<string, Override>; cues: Cue[] } => ({
  overrides: overridesAt(tl, t),
  cues: cuesBetween(tl, -Infinity, t),
});

/** The first half of `sample`, for whoever draws. */
export function overridesAt(tl: Timeline, t: number): Map<string, Override> {
  const overrides = new Map<string, Override>();
  for (const { entity, channel, tracks } of lanesOf(tl)) {
    const track =
      tracks[
        Math.max(
          0,
          lastBy(tracks, t, (x) => x.start),
        )
      ];
    const at = t - track.start;
    let value: Override[Channel];
    if (track.type === "keys") value = keysAt(track, at);
    else {
      const angle = track.angle * ease(track.ease, progress(at, track.duration));
      if (track.type === "spin") value = compose(turn(track.axis, angle), track.from);
      else {
        const pose = rollAboutEdge(track.from, track.pivot, track.axis, angle);
        value = channel === "position" ? pose.center : pose.quaternion;
      }
    }
    if (value === undefined) continue;
    let o = overrides.get(entity);
    if (!o) overrides.set(entity, (o = {}));
    (o as Record<Channel, unknown>)[channel] = value;
  }
  return overrides;
}

const inOrder = new WeakMap<Timeline, readonly Cue[]>();

/** Cues after `from`, up to and including `to`, in the order they fire. */
export function cuesBetween(tl: Timeline, from: number, to: number, includeFrom = false): Cue[] {
  let list = inOrder.get(tl);
  if (!list) inOrder.set(tl, (list = [...tl.cues].sort((a, b) => a.t - b.t)));
  const out: Cue[] = [];
  for (let i = lastBy(list, to, (c) => c.t); i >= 0 && (includeFrom ? list[i].t >= from : list[i].t > from); i--)
    out.push(list[i]);
  return out.reverse();
}
