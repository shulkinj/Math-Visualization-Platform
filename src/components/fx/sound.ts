/** Small sounds made on the spot with WebAudio, so there are no files to load. Silent until someone turns them on. */
export type SoundName = "tick" | "whoosh" | "pop" | "thud" | "stamp" | "coin" | "fanfare" | "wrong";

let context: AudioContext | null = null;
let on = false;
const listeners = new Set<() => void>();

export const soundOn = () => on;
export const onSoundChange = (fn: () => void) => (listeners.add(fn), () => void listeners.delete(fn));

/** Browsers only allow sound after a click, so call this from one. */
export function setSound(next: boolean) {
  on = next;
  try {
    if (on) {
      context ??= new AudioContext();
      void context.resume();
    }
  } catch {
    // No audio on this device. Everything works without it.
  }
  for (const fn of [...listeners]) fn();
}

function tone(
  c: AudioContext,
  type: OscillatorType,
  from: number,
  to: number,
  seconds: number,
  volume: number,
  delay = 0,
) {
  const start = c.currentTime + delay;
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(from, start);
  osc.frequency.exponentialRampToValueAtTime(to, start + seconds);
  gain.gain.setValueAtTime(volume, start);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
  osc.connect(gain).connect(c.destination);
  osc.start(start);
  osc.stop(start + seconds);
}

function noise(c: AudioContext, from: number, to: number, seconds: number, volume: number) {
  const buffer = c.createBuffer(1, Math.ceil(c.sampleRate * seconds), c.sampleRate);
  const data = buffer.getChannelData(0);
  // Sound only, never a game decision, so it needn't be seeded.
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const source = c.createBufferSource();
  source.buffer = buffer;
  const filter = c.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.setValueAtTime(from, c.currentTime);
  filter.frequency.exponentialRampToValueAtTime(to, c.currentTime + seconds);
  const gain = c.createGain();
  gain.gain.setValueAtTime(volume, c.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + seconds);
  source.connect(filter).connect(gain).connect(c.destination);
  source.start();
}

const PLAY: Record<SoundName, (c: AudioContext) => void> = {
  tick: (c) => tone(c, "square", 1100, 900, 0.03, 0.05),
  whoosh: (c) => noise(c, 400, 2400, 0.28, 0.16),
  pop: (c) => tone(c, "sine", 320, 760, 0.09, 0.2),
  thud: (c) => tone(c, "sine", 150, 45, 0.22, 0.4),
  stamp: (c) => (tone(c, "sine", 190, 50, 0.16, 0.4), noise(c, 900, 200, 0.08, 0.2)),
  coin: (c) => (tone(c, "triangle", 880, 900, 0.07, 0.12), tone(c, "triangle", 1320, 1330, 0.16, 0.12, 0.07)),
  wrong: (c) => tone(c, "sawtooth", 220, 130, 0.25, 0.08),
  fanfare: (c) =>
    [523, 659, 784, 1047].forEach((f, i) => tone(c, "triangle", f, f, i === 3 ? 0.7 : 0.18, 0.18, i * 0.13)),
};

export function play(name: SoundName) {
  if (on && context?.state === "running") PLAY[name](context);
}
