import { describe, expect, it } from "vitest";
import {
  beat,
  bump,
  calmed,
  cue,
  delay,
  dock,
  ease,
  fall,
  keys,
  lowestPoint,
  parallel,
  particlesAt,
  Playback,
  roll,
  rollAndSettle,
  rollBox,
  sample,
  sequence,
  settle,
  shakeAt,
  standingBox,
  stretch,
  timeline,
  type Vec3,
  wait,
} from "./index";

const slide = (id: string, from: number, to: number, duration = 1) =>
  keys(id, "position", [
    { t: 0, value: [from, 0, 0] },
    { t: duration, value: [to, 0, 0] },
  ]);
const x = (tl: Parameters<typeof sample>[0], t: number, id = "a") => sample(tl, t).overrides.get(id)?.position?.[0];
const names = (list: { name: string }[]) => list.map((c) => c.name);

describe("sampling", () => {
  it("is exact at the start, middle and end, and holds before and after", () => {
    const tl = slide("a", 2, 4);
    expect([-1, 0, 0.5, 1, 9].map((t) => x(tl, t))).toEqual([2, 2, 3, 4, 4]);
  });

  it("eases like the rest of the project", () => {
    expect(ease("smooth", 0.25)).toBeLessThan(0.15);
    for (const name of ["linear", "smooth", "fall", "land", "overshoot"] as const) {
      expect(ease(name, 0)).toBe(0);
      expect(ease(name, 1)).toBe(1);
    }
    expect(ease("thereAndBack", 1)).toBe(0);
  });

  it("overrides only what a track mentions", () => {
    const tl = parallel(slide("a", 0, 1), keys("b", "opacity", [{ t: 0, value: 0.5 }]));
    const { overrides } = sample(tl, 0.5);
    expect(overrides.get("b")).toEqual({ opacity: 0.5 });
    expect(Object.keys(overrides.get("a")!)).toEqual(["position"]);
    expect(overrides.has("c")).toBe(false);
  });

  it("handles jumps, empty timelines and moves that take no time", () => {
    const jump = keys("a", "opacity", [{ t: 0, value: 0 }, { t: 1, value: 0 }, { t: 1, value: 1 }]); // prettier-ignore
    expect(sample(jump, 0.999).overrides.get("a")?.opacity).toBe(0);
    expect(sample(jump, 1).overrides.get("a")?.opacity).toBe(1);
    expect(sample(timeline({}), 1).overrides.size).toBe(0);
    const box = standingBox({ x: 0, y: 0 });
    expect(sample(roll("a", box, "east", 0), 0).overrides.get("a")?.position?.[0]).toBeCloseTo(1.5);
  });
});

describe("composition", () => {
  it("plays a sequence one after another", () => {
    const tl = sequence(slide("a", 0, 1), wait(0.5), slide("a", 1, 3, 2), slide("b", 5, 6));
    expect(tl.duration).toBe(4.5);
    expect([0, 1, 1.25, 1.5, 2.5, 3.5, 4.5].map((t) => x(tl, t))).toEqual([0, 1, 1, 1, 2, 3, 3]);
    // Something that moves later waits where it will start, so the scene can already say where it ends.
    expect(x(tl, 0, "b")).toBe(5);
  });

  it("plays parallel parts together, as long as the longest", () => {
    const tl = parallel(slide("a", 0, 1, 1), slide("b", 0, 1, 2));
    expect(tl.duration).toBe(2);
    expect([x(tl, 1), x(tl, 1, "b")]).toEqual([1, 0.5]);
  });

  it("lets the later start win when two tracks disagree, in whatever order they're listed", () => {
    const [early, late] = [slide("a", 0, 10, 2), delay(slide("a", 50, 60), 1)];
    for (const tl of [parallel(early, late), parallel(late, early)])
      expect([x(tl, 0.5)! < 10, x(tl, 1), x(tl, 2)]).toEqual([true, 50, 60]);
  });

  it("moves beats, cues and effects along with everything else", () => {
    const box = standingBox({ x: 0, y: 0 });
    const tl = stretch(sequence(wait(1), beat("hit", bump("a", box, "east"))), 2);
    expect(tl.beats).toEqual([{ name: "hit", start: 2, duration: 0.6 }]);
    expect(tl.cues[0].t).toBeCloseTo(2.24);
    expect(tl.effects[0]).toMatchObject({ t: 2.24, duration: 0.6 });
  });

  it("gets short and still for reduced motion, but keeps every cue", () => {
    const tl = dock("a", standingBox({ x: 0, y: 0 }));
    const calm = calmed(tl);
    expect(calm.duration).toBeCloseTo(tl.duration * 0.15);
    expect(calm.effects).toEqual([]);
    expect(names([...calm.cues])).toEqual(names([...tl.cues]));
  });
});

describe("cues and playback", () => {
  const tl = parallel(delay(cue("late"), 1), cue("first"), delay(cue("mid"), 0.5), delay(cue("mid2"), 0.5), wait(2));

  it("lists fired cues in the order they happen", () => {
    expect(names(sample(tl, 0.5).cues)).toEqual(["first", "mid", "mid2"]);
    expect(names(sample(tl, 5).cues)).toEqual(["first", "mid", "mid2", "late"]);
  });

  it("fires each cue once, even when a frame lands right on it or skips several", () => {
    const p = new Playback(tl);
    expect(names(p.advance(0))).toEqual(["first"]);
    expect(names(p.advance(0.5))).toEqual(["mid", "mid2"]);
    expect(names(p.advance(0.1))).toEqual([]);
    expect(names(p.advance(5))).toEqual(["late"]);
    expect([p.done, p.playing, p.time]).toEqual([true, false, 2]);
    expect(names(new Playback(tl).advance(9))).toEqual(["first", "mid", "mid2", "late"]);
  });

  it("fires cues again after seeking backwards, and none while jumping", () => {
    const p = new Playback(tl);
    p.advance(1.5);
    p.seek(0.5);
    expect(p.done).toBe(false);
    expect(names(p.advance(0.1))).toEqual(["mid", "mid2"]);
    p.seek(1.2);
    expect(names(p.advance(0.1))).toEqual([]);
  });

  it("pauses, changes speed, skips to the end and plays again", () => {
    const p = new Playback(tl);
    p.advance(0.2);
    p.pause();
    expect(p.advance(1)).toEqual([]);
    expect(p.time).toBeCloseTo(0.2);
    p.play();
    p.setRate(2);
    p.advance(0.1);
    expect(p.time).toBeCloseTo(0.4);
    expect(names(p.skipToEnd())).toEqual(["mid", "mid2", "late"]);
    expect([p.done, p.advance(1)]).toEqual([true, []]);
    p.play();
    expect(p.time).toBe(0);
  });

  it("is done when the timeline is, but keeps time for the last particles", () => {
    const p = new Playback(dock("a", standingBox({ x: 0, y: 0 })));
    const short = new Playback(timeline({ duration: 0.1, effects: p.timeline.effects }));
    short.advance(0.2);
    expect([short.done, short.playing]).toEqual([true, true]);
    short.advance(5);
    expect(short.time).toBeCloseTo(1.2);
  });
});

describe("moves", () => {
  const start = standingBox({ x: 0, y: 0 });
  const pose = (tl: ReturnType<typeof roll>, t: number) => sample(tl, t).overrides.get("a")!;

  it("ends a roll where rollBox says, and stays on the floor while settling", () => {
    for (const box of [start, rollBox(start, "east"), rollBox(start, "north")]) {
      const tl = rollAndSettle("a", box, "east");
      const end = rollBox(box, "east");
      pose(tl, tl.duration).position!.forEach((n, i) => expect(n).toBeCloseTo(end.center[i], 9));
      expect(names([...tl.cues])).toEqual(["land"]);
      const dip = settle("a", end);
      for (let t = 0; t <= dip.duration; t += 0.01) {
        const o = pose(dip, t);
        const size = end.size.map((n, i) => n * o.scale![i]) as unknown as Vec3;
        expect(lowestPoint({ center: o.position!, quaternion: end.quaternion, size })).toBeCloseTo(0, 9);
      }
    }
  });

  it("recoils from a bump to where it began, and falls well below the floor", () => {
    const hit = bump("a", start, "west");
    pose(hit, hit.duration).position!.forEach((n, i) => expect(n).toBeCloseTo(start.center[i], 9));
    expect(pose(hit, 0.15).position![0]).toBeLessThan(-0.05);
    const drop = fall("a", start, "west");
    expect(pose(drop, 9).position![1]).toBeLessThan(-5);
    expect(pose(drop, 9).opacity).toBe(0);
  });
});

describe("seeded effects", () => {
  const burst = { type: "burst", t: 1, duration: 1, position: [0, 0, 0], color: "#fff", count: 30, seed: 7 } as const;
  const shake = { type: "shake", t: 0, duration: 0.5, amplitude: 0.2, seed: 7 } as const;

  it("look the same every time, and different for another seed", () => {
    expect(particlesAt(burst, 1.3)).toEqual(particlesAt({ ...burst }, 1.3));
    expect(particlesAt({ ...burst, seed: 8 }, 1.3)).not.toEqual(particlesAt(burst, 1.3));
    expect(shakeAt(shake, 0.1)).toEqual(shakeAt({ ...shake }, 0.1));
    expect(shakeAt({ ...shake, seed: 8 }, 0.1)).not.toEqual(shakeAt(shake, 0.1));
  });

  it("start and stop on time", () => {
    expect([particlesAt(burst, 0.99), particlesAt(burst, 2)]).toEqual([[], []]);
    expect(particlesAt(burst, 1)).toHaveLength(30);
    expect(shakeAt(shake, 0.5)).toEqual([0, 0]);
    for (let t = 0; t < 0.5; t += 0.01) expect(Math.hypot(...shakeAt(shake, t))).toBeLessThan(0.3);
  });

  it("keep the same first particles under a cap", () =>
    expect(particlesAt(burst, 1.1, 5)).toEqual(particlesAt(burst, 1.1).slice(0, 5)));
});
