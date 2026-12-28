import { type Direction, directionToWorld } from "./grid";
import { add, compose, mix, NO_TURN, ONE, rotate, scale, turn, type Vec3 } from "./math";
import { type Box, halfExtents, hingeToward, rollBox } from "./roll";
import { cue, delay, keys, parallel, sequence, type Timeline, timeline } from "./timeline";

/** Ready-made timelines for boxes. Join them with `sequence` and `parallel`, and each is still plain data. */

/** A quarter roll, by itself: no settling and no cue. */
export function roll(id: string, box: Box, direction: Direction, duration = 0.32): Timeline {
  const { pivot, axis } = hingeToward(box, direction);
  const from = { center: box.center, quaternion: box.quaternion };
  return timeline({
    tracks: [{ type: "roll", entity: id, start: 0, duration, ease: "smooth", from, pivot, axis, angle: Math.PI / 2 }],
  });
}

/** Squashes for an instant, keeping its base on the floor. */
export function settle(id: string, box: Box, duration = 0.14, amount = 0.05): Timeline {
  const up = [0, 1, 2].map((i) => Math.abs(rotate(box.quaternion, [+(i === 0), +(i === 1), +(i === 2)])[1]));
  const vertical = up.indexOf(Math.max(...up));
  const squashed = [0, 1, 2].map((i) => (i === vertical ? 1 - amount : 1 + amount / 2)) as unknown as Vec3;
  const drop = add(box.center, [0, -halfExtents(box)[1] * amount, 0]);
  const dip = <V>(rest: V, low: V) => [
    { t: 0, value: rest },
    { t: duration * 0.4, value: low, ease: "land" as const },
    { t: duration, value: rest, ease: "smooth" as const },
  ];
  return parallel(keys(id, "scale", dip(ONE, squashed)), keys(id, "position", dip(box.center, drop)));
}

/** Rolls, fires the cue "land", and settles. `rollBox` gives the place it ends. */
export const rollAndSettle = (id: string, box: Box, direction: Direction, duration?: number): Timeline =>
  sequence(roll(id, box, direction, duration), parallel(cue("land"), settle(id, rollBox(box, direction))));

/** Tips toward something in the way and drops back. Fires the cue "bump". */
export function bump(id: string, box: Box, direction: Direction, seed = 1): Timeline {
  const { pivot, axis } = hingeToward(box, direction);
  const from = { center: box.center, quaternion: box.quaternion };
  const angle = 0.2;
  const tip = { type: "roll" as const, entity: id, start: 0, duration: 0.3, ease: "thereAndBack" as const };
  return parallel(
    timeline({
      tracks: [{ ...tip, from, pivot, axis, angle }],
      effects: [{ type: "shake", t: 0.12, duration: 0.3, amplitude: 0.12, seed }],
    }),
    delay(cue("bump"), 0.12),
  );
}

/** Pushed along the floor without turning, as by a conveyor or another block. Fires the cue "slide". */
export function slide(id: string, box: Box, direction: Direction, cells = 1, duration = 0.3 * cells): Timeline {
  return parallel(
    cue("slide"),
    keys(id, "position", [
      { t: 0, value: box.center },
      { t: duration, value: slideBox(box, direction, cells).center },
    ]),
  );
}

export const slideBox = (box: Box, direction: Direction, cells = 1): Box => ({
  ...box,
  center: add(box.center, scale(directionToWorld(direction), cells)),
});

/** From one place to another in an arc, `height` cells up at its middle. For pawns, and for a flag that's knocked away. */
export function hop(id: string, from: Vec3, to: Vec3, height = 0.8, duration = 0.45): Timeline {
  const steps = 8;
  const at = (p: number) => add(mix(from, to, p), [0, 4 * height * p * (1 - p), 0]);
  return parallel(
    keys(id, "position", Array.from({ length: steps + 1 }, (_, i) => {
      return { t: (i / steps) * duration, value: at(i / steps), ease: "linear" as const };
    })), // prettier-ignore
    delay(cue("land"), duration),
  );
}

/** Draws a path out from its start, and leaves it there. */
export const reveal = (id: string, duration = 0.6): Timeline =>
  keys(id, "progress", [
    { t: 0, value: 0 },
    { t: duration, value: 1, ease: "linear" },
  ]);

/** Sends a short pulse along a path. Nothing is left of it afterward. */
export function pulse(id: string, duration = 0.6, length = 0.25): Timeline {
  const end = duration * (1 - length);
  return parallel(
    keys(id, "progress", [{ t: 0, value: 0 }, { t: end, value: 1, ease: "linear" }]), // prettier-ignore
    keys(id, "tail", [{ t: 0, value: 0 }, { t: duration - end, value: 0 }, { t: duration, value: 1, ease: "linear" }]), // prettier-ignore
  );
}

/** Tumbles down out of sight, turning the way it was heading. Fires the cue "fall". */
export function fall(id: string, box: Box, direction: Direction, duration = 0.9): Timeline {
  const { axis } = hingeToward(box, direction);
  const drift = scale(directionToWorld(direction), 0.8);
  const end = add(box.center, add(drift, [0, -9, 0]));
  return parallel(
    cue("fall"),
    keys(id, "position", [
      { t: 0, value: box.center },
      { t: duration, value: end, ease: "fall" },
    ]),
    timeline({
      tracks: [{ type: "spin", entity: id, start: 0, duration, ease: "linear", from: box.quaternion, axis, angle: 5 }],
    }),
    keys(id, "opacity", [
      { t: duration * 0.55, value: 1 },
      { t: duration, value: 0 },
    ]),
  );
}

export interface DockOptions {
  /** A beacon to flare. */
  beacon?: string;
  /** A label to float up, such as "+10". Give it an opacity of 0 in the scene. */
  label?: string;
  color?: string;
  seed?: number;
}

/** Sinks into a goal, with a flare, a burst and a floating label. Fires the cue "dock". */
export function dock(id: string, box: Box, { beacon, label, color = "#FFFFFF", seed = 1 }: DockOptions = {}): Timeline {
  const h = halfExtents(box)[1];
  const floor: Vec3 = [box.center[0], box.center[1] - h, box.center[2]];
  const parts = [
    cue("dock"),
    keys(id, "position", [
      { t: 0, value: box.center },
      { t: 0.55, value: add(box.center, [0, -2.2 * h, 0]) },
    ]),
    keys(id, "opacity", [
      { t: 0.3, value: 1 },
      { t: 0.55, value: 0 },
    ]),
    timeline({
      effects: [{ type: "burst", t: 0.3, duration: 0.9, position: floor, color, count: 48, seed }],
    }),
  ];
  if (beacon)
    parts.push(
      keys(beacon, "emissive", [
        { t: 0, value: 1 },
        { t: 0.35, value: 3 },
        { t: 1.1, value: 1 },
      ]),
    );
  if (label)
    parts.push(
      keys(label, "position", [
        { t: 0.25, value: add(floor, [0, 0.8, 0]) },
        { t: 1.3, value: add(floor, [0, 2.8, 0]), ease: "land" },
      ]),
      keys(label, "opacity", [
        { t: 0.25, value: 0 },
        { t: 0.4, value: 1 },
        { t: 1, value: 1 },
        { t: 1.3, value: 0 },
      ]),
    );
  return parallel(...parts);
}

/** Drops in from above, for a new or returning box. */
export function appear(id: string, box: Box, duration = 0.45): Timeline {
  return parallel(
    keys(id, "position", [
      { t: 0, value: add(box.center, [0, 2.5, 0]) },
      { t: duration, value: box.center, ease: "fall" },
    ]),
    keys(id, "opacity", [
      { t: 0, value: 0 },
      { t: duration * 0.5, value: 1 },
    ]),
    keys(id, "quaternion", [
      { t: 0, value: compose(turn([0, 1, 0], -0.4), box.quaternion ?? NO_TURN) },
      { t: duration, value: box.quaternion },
    ]),
  );
}
