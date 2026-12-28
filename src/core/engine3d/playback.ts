import { type Cue, cuesBetween, effectsEnd, type Timeline } from "./timeline";

/**
 * Plays one timeline. It has no clock of its own: whoever draws calls `advance` with the seconds that went by.
 * Time runs on past the end until the last particle is gone, but `done` is true as soon as the timeline is.
 */
export class Playback {
  readonly timeline: Timeline;
  /** When everything has stopped, particles included. */
  readonly end: number;
  time = 0;
  playing: boolean;
  rate = 1;
  /** Whether a cue at exactly the current time is still to come. */
  private fresh = true;

  constructor(timeline: Timeline, playing = true) {
    this.timeline = timeline;
    this.end = effectsEnd(timeline);
    this.playing = playing;
  }

  get done(): boolean {
    return this.time >= this.timeline.duration && !this.fresh;
  }

  /** Moves on, and returns the cues passed on the way. */
  advance(seconds: number): Cue[] {
    if (!this.playing) return [];
    const from = this.time;
    this.time = Math.min(this.end, from + Math.max(0, seconds) * this.rate);
    const cues = cuesBetween(this.timeline, from, this.time, this.fresh);
    this.fresh = false;
    if (this.time >= this.end) this.playing = false;
    return cues;
  }

  /** From where it is, or from the start if it has finished. */
  play(): void {
    if (this.time >= this.end && !this.fresh) this.seek(0);
    this.playing = true;
  }

  pause(): void {
    this.playing = false;
  }

  /** Jumps without firing the cues in between. Going back means they fire again when they're next passed. */
  seek(time: number): void {
    this.time = Math.min(this.end, Math.max(0, time));
    this.fresh = true;
  }

  setRate(rate: number): void {
    this.rate = Math.max(0, rate);
  }

  /** Shows the end at once, silently. Returns the cues that were skipped, for a game that needs them. */
  skipToEnd(): Cue[] {
    const skipped = cuesBetween(this.timeline, this.time, this.end, this.fresh);
    this.time = this.end;
    this.fresh = false;
    this.playing = false;
    return skipped;
  }
}
