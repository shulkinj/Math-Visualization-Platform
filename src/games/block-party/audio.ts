/**
 * What the teacher's screen plays when four games run at once. The pod in focus, or under the pointer, is heard in
 * full. The others are quiet, come from their side of the screen, and make one sound each half second at most.
 */
import type { SoundName } from "../../components/fx";
import { layoutPanels } from "../../core/engine3d";

const SOUNDS: Record<string, SoundName> = {
  land: "roll",
  bump: "bump",
  fall: "whistle",
  dock: "chime",
  spawn: "pop",
};
const QUIET = 0.28;
const GAP_MS = 500;

export interface Heard {
  sound: SoundName;
  volume: number;
  /** -1 is left and 1 is right. */
  pan: number;
}

/** Which side of the screen a panel is on. */
export function panOf(index: number, count: number): number {
  const { x, width } = layoutPanels(count, 1.6, 0.9)[index];
  return Math.round((((x + width / 2) / 1.6) * 2 - 1) * 100) / 100;
}

export class PodMixer {
  private last = new Map<number, number>();

  /** Null for a cue that should stay silent. `now` is in milliseconds. */
  hear(cue: string, pod: number, loud: number | null, pods: readonly number[], now: number): Heard | null {
    const sound = SOUNDS[cue];
    if (!sound) return null;
    if (pods.length === 1 || pod === loud) return { sound, volume: 1, pan: 0 };
    // From across the room only the big moments matter, and every roll would use up the pod's one sound.
    if (cue === "land" || cue === "spawn" || now - (this.last.get(pod) ?? -Infinity) < GAP_MS) return null;
    this.last.set(pod, now);
    return { sound, volume: QUIET, pan: panOf(pods.indexOf(pod), pods.length) };
  }
}
