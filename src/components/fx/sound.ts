/**
 * Party-game sounds made on the spot with WebAudio, so there are no files to load: brass hits, mallets, a drum kit
 * and a muted trombone, all in C so that sounds which overlap still fit together. Silent until someone turns them on.
 */

/** Where a sound is being played: live, or into a recording for checking levels. */
interface Desk {
  c: BaseAudioContext;
  out: AudioNode;
  /** When the sound starts. */
  t: number;
}

// ---------- Instruments. Every note fades in over a few ms, because a hard start is heard as a click. ----------

const SILENT = 0.0001;
const semitones = (n: number) => 2 ** (n / 12);
/** Notes by distance from middle C. */
const note = (n: number) => 261.63 * semitones(n);

function fade({ c, out, t }: Desk, at: number, seconds: number, volume: number, attack = 0.004, hold = 0) {
  const g = c.createGain();
  g.gain.setValueAtTime(SILENT, t + at);
  g.gain.exponentialRampToValueAtTime(volume, t + at + attack);
  g.gain.setValueAtTime(volume, t + at + attack + hold);
  g.gain.exponentialRampToValueAtTime(SILENT, t + at + Math.max(seconds, attack + hold + 0.01));
  g.connect(out);
  return g;
}

interface Tone {
  type?: OscillatorType;
  at?: number;
  /** Slides here by the end. */
  to?: number;
  attack?: number;
  hold?: number;
}
function tone(d: Desk, f: number, seconds: number, volume: number, o: Tone = {}, into?: AudioNode) {
  const { type = "sine", at = 0, to = f, attack, hold } = o;
  const osc = d.c.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(f, d.t + at);
  if (to !== f) osc.frequency.exponentialRampToValueAtTime(to, d.t + at + seconds);
  osc.connect(fade(into ? { ...d, out: into } : d, at, seconds, volume, attack, hold));
  osc.start(d.t + at);
  osc.stop(d.t + at + seconds + 0.02);
  return osc;
}

const hiss = new WeakMap<BaseAudioContext, AudioBuffer>();
function noise(
  d: Desk,
  kind: BiquadFilterType,
  from: number,
  to: number,
  seconds: number,
  volume: number,
  at = 0,
  attack = 0.002,
) {
  let buffer = hiss.get(d.c);
  if (!buffer) {
    buffer = d.c.createBuffer(1, d.c.sampleRate, d.c.sampleRate);
    const data = buffer.getChannelData(0);
    // Sound only, never a game decision, so it needn't be seeded.
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    hiss.set(d.c, buffer);
  }
  const source = d.c.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  const filter = d.c.createBiquadFilter();
  filter.type = kind;
  filter.frequency.setValueAtTime(from, d.t + at);
  filter.frequency.exponentialRampToValueAtTime(to, d.t + at + seconds);
  source.connect(filter).connect(fade(d, at, seconds, volume, attack));
  source.start(d.t + at, Math.random() * 0.5);
  source.stop(d.t + at + seconds + 0.02);
}

/** A wooden bar: the note, and a short knock two octaves up. */
function mallet(d: Desk, n: number, volume: number, at = 0, seconds = 0.32) {
  tone(d, note(n), seconds, volume, { at });
  tone(d, note(n + 24), seconds / 4, volume * 0.35, { at });
}

/** A horn section. The filter opens and closes with each hit, which is what makes it bark. */
function brass(d: Desk, notes: number[], seconds: number, volume: number, at = 0, fall = 0) {
  const start = d.t + at;
  const filter = d.c.createBiquadFilter();
  filter.type = "lowpass";
  filter.Q.value = 1.5;
  filter.frequency.setValueAtTime(500, start);
  filter.frequency.exponentialRampToValueAtTime(3200, start + 0.05);
  filter.frequency.exponentialRampToValueAtTime(900, start + seconds);
  filter.connect(d.out);
  for (const n of notes)
    for (const detune of [-7, 7]) {
      const o = { type: "sawtooth" as const, at, attack: 0.018, hold: seconds * 0.45 };
      const osc = tone(d, note(n), seconds, volume / notes.length, o, filter);
      osc.detune.setValueAtTime(detune, start);
      if (fall) osc.detune.linearRampToValueAtTime(detune - fall * 100, start + seconds);
    }
}

/** One "wah" from a trombone with a plunger over the bell. */
function wah(d: Desk, n: number, seconds: number, volume: number, at = 0, droop = 0) {
  const start = d.t + at;
  const filter = d.c.createBiquadFilter();
  filter.type = "lowpass";
  filter.Q.value = 6;
  filter.frequency.setValueAtTime(260, start);
  filter.frequency.exponentialRampToValueAtTime(1300, start + seconds * 0.35);
  filter.frequency.exponentialRampToValueAtTime(280, start + seconds);
  filter.connect(d.out);
  const o = { type: "sawtooth" as const, at, attack: 0.03, hold: seconds * 0.5, to: note(n - droop) };
  tone(d, note(n), seconds, volume, o, filter);
}

const kick = (d: Desk, volume: number, at = 0) => tone(d, 150, 0.24, volume, { at, to: 42 });
const cymbal = (d: Desk, seconds: number, volume: number, at = 0) =>
  noise(d, "highpass", 7000, 5000, seconds, volume, at);
function snare(d: Desk, volume: number, at = 0) {
  noise(d, "bandpass", 2200, 1500, 0.13, volume, at);
  tone(d, 210, 0.08, volume * 0.6, { type: "triangle", at, to: 150 });
}

// ---------- The sounds ----------

/** A scale with no sour notes, for things that climb one step at a time. */
const CLIMB = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
const climb = (step: number) => CLIMB[Math.min(step, CLIMB.length - 1)];

/** `step` makes repeats climb: the third coin in a row is higher than the first. */
const SOUNDS = {
  /** A woodblock. */
  tick: (d) => tone(d, 1250, 0.05, 0.16, { to: 950, attack: 0.001 }),
  whoosh: (d) => noise(d, "bandpass", 350, 2600, 0.3, 0.65, 0, 0.12),
  /** A bubble. */
  pop: (d, step) => {
    const f = note(climb(step));
    tone(d, f, 0.1, 0.3, { to: f * 1.9 });
    tone(d, f * 2, 0.05, 0.08, { at: 0.05 });
  },
  thud: (d) => (kick(d, 0.55), noise(d, "lowpass", 900, 200, 0.07, 0.2)),
  /** A rubber stamp hitting a desk, with a dab of horns. */
  stamp: (d) => {
    kick(d, 0.5);
    snare(d, 0.28);
    brass(d, [-12, -5], 0.16, 0.16);
  },
  coin: (d, step) => {
    const n = 19 + (climb(step) % 24);
    tone(d, note(n), 0.07, 0.13, { type: "triangle" });
    tone(d, note(n + 5), 0.3, 0.2, { type: "triangle", at: 0.07 });
    cymbal(d, 0.08, 0.06, 0.07);
  },
  ding: (d) => (tone(d, note(31), 0.6, 0.18), tone(d, note(43), 0.35, 0.06), mallet(d, 24, 0.1, 0, 0.2)),
  /** A poker chip on the pile. */
  clack: (d, step) => {
    tone(d, 1900 * semitones(step), 0.045, 0.3, { type: "triangle", to: 1300, attack: 0.001 });
    noise(d, "bandpass", 4200, 3000, 0.05, 0.5, 0.012);
  },
  /** Plucked bass, waiting: dum, dum. */
  heartbeat: (d) => {
    tone(d, note(-24), 0.3, 0.5, { type: "triangle" });
    tone(d, note(-25), 0.4, 0.42, { type: "triangle", at: 0.24 });
    noise(d, "bandpass", 3000, 2600, 0.03, 0.1, 0.24);
  },
  /** Wah-wahhh. Silly, never scolding. */
  wrong: (d) => (wah(d, -5, 0.2, 0.2), wah(d, -8, 0.42, 0.2, 0.21, 2)),
  /** A fill, then the whole band. For a twist's title. */
  title: (d) => {
    [0, 0.08, 0.16].forEach((at, i) => snare(d, 0.16 + i * 0.05, at));
    kick(d, 0.55, 0.25);
    brass(d, [-12, 0, 4, 7, 10], 0.55, 0.42, 0.25);
    cymbal(d, 0.9, 0.12, 0.25);
  },
  /** Sticks on a snare, louder and louder, then a crash. */
  drumroll: (d) => {
    const hits = 46;
    for (let i = 0; i < hits; i++) {
      const loud = 0.05 + 0.15 * (i / hits) ** 1.5;
      noise(d, "bandpass", 1900, 1500, 0.07, loud * (i % 2 ? 0.8 : 1), (i * 2.05) / hits);
    }
    kick(d, 0.5, 2.08);
    cymbal(d, 1.1, 0.16, 2.08);
  },
  /** A card nobody here wrote: a small shrug. */
  shrug: (d) => (mallet(d, 7, 0.2), mallet(d, 3, 0.2, 0.13)),
  /** FAKE: the stamp comes down and the horns fall off it. */
  fake: (d) => {
    kick(d, 0.5);
    snare(d, 0.3);
    brass(d, [-12, -6, 0], 0.5, 0.36, 0.02, 5);
  },
  /** Somebody fell for it: ba-dum, tss. */
  rimshot: (d) => {
    snare(d, 0.3);
    tone(d, 130, 0.2, 0.45, { at: 0.13, to: 80 });
    kick(d, 0.5, 0.3);
    cymbal(d, 0.7, 0.2, 0.3);
  },
  /** Tiptoes, then a gleam. */
  liar: (d) => {
    [0, 1, 2, 3].forEach((n, i) => mallet(d, n, 0.2, i * 0.11, 0.14));
    brass(d, [0, 3, 6, 9], 0.4, 0.26, 0.5);
    tone(d, note(31), 0.8, 0.14, { at: 0.56 });
  },
  /** The tape jams, then the villain's chord. */
  glitch: (d) => {
    [-12, 14, -10, 19, -20].forEach((n, i) => tone(d, note(n), 0.05, 0.12, { type: "square", at: i * 0.055 }));
    kick(d, 0.5, 0.32);
    brass(d, [-24, -12, -9, -6], 0.75, 0.4, 0.32);
  },
  /** A pen across paper: one long stroke with a little scratch in it. */
  pen: (d) => {
    noise(d, "bandpass", 2400, 4200, 0.9, 0.12, 0, 0.08);
    for (let i = 0; i < 9; i++) noise(d, "bandpass", 3600, 2800, 0.05, 0.05 + (i % 3) * 0.02, 0.05 + i * 0.09);
    tone(d, note(12), 0.9, 0.05, { to: note(24), attack: 0.2 });
  },
  /** Color running over land: drops, each a little higher. */
  ripple: (d, step) => {
    [0, 4, 7, 12, 16].forEach((n, i) => {
      const f = note(n + climb(step));
      tone(d, f, 0.22, 0.13, { at: i * 0.06, to: f * 1.12 });
    });
    noise(d, "lowpass", 500, 1600, 0.45, 0.12, 0, 0.15);
  },
  /** A wooden block tipping over onto tiles. */
  roll: (d) => {
    tone(d, 190, 0.09, 0.32, { to: 95, attack: 0.002 });
    noise(d, "bandpass", 1400, 700, 0.04, 0.22);
  },
  /** Two of them knocking together. Each knock after the first in a chain is higher. */
  bump: (d, step) => {
    const f = 420 * semitones(climb(step));
    tone(d, f, 0.08, 0.34, { type: "triangle", to: f * 0.7, attack: 0.001 });
    tone(d, f * 1.5, 0.05, 0.16, { type: "triangle", at: 0.03, attack: 0.001 });
    noise(d, "bandpass", 2600, 1500, 0.05, 0.4);
  },
  /** Something falling a long way. */
  whistle: (d) => tone(d, note(31), 0.75, 0.16, { to: note(7), attack: 0.03, hold: 0.45 }),
  /** Home at last: three notes up and a shimmer. */
  chime: (d) => {
    [12, 16, 19].forEach((n, i) => mallet(d, n, 0.2, i * 0.07, 0.4));
    tone(d, note(31), 0.7, 0.1, { at: 0.2 });
    cymbal(d, 0.5, 0.05, 0.2);
  },
  /** Ta-da-da-DAAA. */
  fanfare: (d) => {
    [0, 0.13, 0.26].forEach((at, i) => brass(d, [[0, 4], [0, 4], [4, 7]][i], 0.11, 0.26, at)); // prettier-ignore
    brass(d, [0, 4, 7, 12], 0.8, 0.42, 0.4);
    kick(d, 0.45, 0.4);
    cymbal(d, 1, 0.13, 0.4);
  },
  /** Two bars of swing for the winner. */
  win: (d) => {
    const beat = 0.22;
    const line: [number, number[], number][] = [
      [0, [0, 4, 7], 0.15],
      [1, [0, 4, 7], 0.12],
      [1.67, [2, 5, 9], 0.12],
      [3, [4, 7, 12], 0.3],
      [5, [2, 5, 9], 0.12],
      [5.67, [5, 9, 12], 0.12],
      [7, [0, 4, 7, 10, 16], 1.1],
    ];
    for (const [b, chord, seconds] of line) brass(d, chord, seconds, 0.36, b * beat);
    [0, 2, 4, 6, 7].forEach((b, i) => tone(d, note([-24, -17, -20, -17, -24][i]), 0.3, 0.3, { type: "triangle", at: b * beat })); // prettier-ignore
    [1, 1.67, 3, 3.67, 5, 5.67].forEach((b) => cymbal(d, 0.07, 0.09, b * beat));
    kick(d, 0.45, 7 * beat);
    cymbal(d, 1.4, 0.16, 7 * beat);
  },
} satisfies Record<string, (d: Desk, step: number) => unknown>;

export type SoundName = keyof typeof SOUNDS;
export const SOUND_NAMES = Object.keys(SOUNDS) as SoundName[];

/** Everything goes through one limiter, so a whole class locking in at once isn't louder than one student. */
function mixer(c: BaseAudioContext) {
  const limit = c.createDynamicsCompressor();
  limit.threshold.value = -14;
  limit.knee.value = 8;
  limit.ratio.value = 12;
  limit.attack.value = 0.002;
  limit.release.value = 0.12;
  limit.connect(c.destination);
  return limit;
}

/** A sound as samples, to check how loud and how long it is. */
export function record(names: SoundName[], seconds = 3, rate = 44_100): Promise<AudioBuffer> {
  const c = new OfflineAudioContext(1, Math.ceil(seconds * rate), rate);
  const out = mixer(c);
  // The limiter starts half closed, and takes a moment to open.
  for (const n of names) SOUNDS[n]({ c, out, t: 0.5 }, 0);
  return c.startRendering();
}

// ---------- On this device ----------

let live: { c: AudioContext; out: AudioNode } | null = null;
let on = false;
const listeners = new Set<() => void>();

export const soundOn = () => on;
export const onSoundChange = (fn: () => void) => (listeners.add(fn), () => void listeners.delete(fn));

/** Phones stop the audio for a call or a locked screen, and leave it stopped. A tap is allowed to start it again. */
const wake = () => {
  if (on && live && live.c.state !== "running") live.c.resume().catch(() => {});
};

/** Browsers only allow sound after a click, so call this from one. */
export function setSound(next: boolean) {
  on = next;
  try {
    if (on) {
      if (!live) {
        const c = new AudioContext();
        live = { c, out: mixer(c) };
        addEventListener("pointerup", wake);
        document.addEventListener("visibilitychange", wake);
      }
      wake();
    }
  } catch {
    // No audio on this device. Everything works without it.
  }
  for (const fn of [...listeners]) fn();
}

const last: Partial<Record<SoundName, number>> = {};
/** Closer together than this, two of the same sound are heard as one. */
const GAP = 0.035;
/** A sound asked for this long ago, while the audio was starting up, is still worth playing. */
const LATE_MS = 250;
const nothing = () => {};

/** `volume` is 1 for as made, and `pan` runs from -1 on the left to 1 on the right. */
export interface PlayOptions {
  volume?: number;
  pan?: number;
}

/** Plays a sound, and returns a way to cut it short. */
export function play(name: SoundName, step = 0, { volume = 1, pan = 0 }: PlayOptions = {}): () => void {
  if (!on || !live) return nothing;
  const { c, out } = live;
  let stopped = false;
  let bus: GainNode | null = null;
  const go = () => {
    const now = c.currentTime;
    if (stopped || now - (last[name] ?? -1) < GAP) return;
    last[name] = now;
    bus = c.createGain();
    bus.gain.value = volume;
    if (pan && "createStereoPanner" in c) {
      const side = c.createStereoPanner();
      side.pan.value = pan;
      bus.connect(side).connect(out);
    } else bus.connect(out);
    SOUNDS[name]({ c, out: bus, t: now + 0.005 }, step);
  };
  if (c.state === "running") go();
  else {
    const asked = performance.now();
    c.resume().then(() => performance.now() - asked < LATE_MS && go(), nothing);
  }
  return () => {
    stopped = true;
    bus?.gain.setTargetAtTime(0, c.currentTime, 0.03);
  };
}
