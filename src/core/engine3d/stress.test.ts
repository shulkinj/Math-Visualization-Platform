/** Random and oversized input, checked against slower code that's plainly right. The seeds are fixed. */
import { describe, expect, it } from "vitest";
import {
  bump,
  type Channel,
  cue,
  cuesBetween,
  delay,
  DIRECTIONS,
  dock,
  edgesOf,
  type Entity,
  fall,
  fitView,
  hop,
  keys,
  mulberry32,
  outward,
  overridesAt,
  parallel,
  pathSegments,
  type PathEntity,
  pick,
  pickEntity,
  place,
  Playback,
  PRISM,
  project,
  pulse,
  reveal,
  rollAndSettle,
  sample,
  sceneBounds,
  type Scene,
  sequence,
  slide,
  solidFrom,
  StageRuntime,
  standingBox,
  stretch,
  type Timeline,
  type Vec3,
  ViewportRuntime,
} from "./index";

const block = standingBox({ x: 1, y: 1 });
const position = (tl: Timeline, t: number, id: string) => overridesAt(tl, t).get(id)?.position;

function randomTimeline(rand: () => number, depth = 3): Timeline {
  const id = pick(rand, ["a", "b", "c"]);
  const direction = pick(rand, DIRECTIONS);
  if (!depth || rand() < 0.3)
    return pick(rand, [
      () => rollAndSettle(id, block, direction),
      () => bump(id, block, direction, 3),
      () => fall(id, block, direction),
      () => dock(id, block, { beacon: "goal", seed: 5 }),
      () => slide(id, block, direction, 2),
      () => hop(id, [0, 0, 0], [1, 2, 3]),
      () => reveal(id),
      () => pulse(id),
      () => cue(`cue ${rand()}`),
    ])();
  const parts = Array.from({ length: 1 + Math.floor(rand() * 4) }, () => randomTimeline(rand, depth - 1));
  return pick(rand, [sequence, parallel, (...l: Timeline[]) => delay(sequence(...l), rand()), (...l: Timeline[]) => stretch(parallel(...l), 0.3 + rand())])(...parts); // prettier-ignore
}

describe("timelines under stress", () => {
  it("fires every cue once and in order, whatever the frame rate", () => {
    const rand = mulberry32(1);
    for (let n = 0; n < 200; n++) {
      const tl = randomTimeline(rand);
      const all = [...tl.cues].map((c) => c.t).sort((a, b) => a - b);
      const playback = new Playback(tl);
      const heard: number[] = [];
      let frames = 0;
      while (playback.playing && frames++ < 1e5)
        heard.push(...playback.advance(rand() < 0.05 ? rand() * 2 : rand() * 0.05).map((c) => c.t));
      expect(heard).toEqual(all);
      expect(playback.done).toBe(true);
    }
  });

  it("gives the same picture at a moment whichever way you got there", () => {
    const rand = mulberry32(2);
    for (let n = 0; n < 100; n++) {
      const tl = randomTimeline(rand);
      const times = Array.from({ length: 20 }, () => rand() * (tl.duration + 0.5));
      const first = times.map((t) => overridesAt(tl, t));
      for (const i of [...times.keys()].reverse()) {
        expect(overridesAt(tl, times[i])).toEqual(first[i]);
        expect(sample(tl, times[i]).overrides).toEqual(first[i]);
        for (const o of first[i].values())
          for (const v of Object.values(o).flat()) expect(Number.isFinite(v)).toBe(true);
      }
    }
  });

  it("finds the right key among many, like a plain search would", () => {
    const rand = mulberry32(3);
    const list = Array.from({ length: 2000 }, (_, i) => ({ t: i * 0.1, value: rand() }));
    const tl = keys("a", "opacity" satisfies Channel, list);
    for (let n = 0; n < 2000; n++) {
      const t = rand() * 200;
      const i = Math.min(
        list.length - 1,
        Math.max(
          0,
          list.findLastIndex((k) => k.t <= t),
        ),
      );
      const next = list[Math.min(i + 1, list.length - 1)];
      const seen = overridesAt(tl, t).get("a")!.opacity!;
      expect(seen).toBeGreaterThanOrEqual(Math.min(list[i].value, next.value) - 1e-9);
      expect(seen).toBeLessThanOrEqual(Math.max(list[i].value, next.value) + 1e-9);
    }
  });

  it("scrubs a replay of 20,000 moves as easily as one of 200", () => {
    const long = (moves: number) =>
      sequence(...Array.from({ length: moves / 8 }, (_, i) => parallel(...Array.from({ length: 8 }, (_, b) => slide(`block${b}`, standingBox({ x: i % 9, y: b }), "east"))))); // prettier-ignore
    const cost = (tl: Timeline) => {
      overridesAt(tl, 0); // sorts it, once
      const from = performance.now();
      for (let i = 0; i < 2000; i++) overridesAt(tl, ((i * 7919) % 2000) * (tl.duration / 2000));
      return performance.now() - from;
    };
    const [short, huge] = [long(200), long(20_000)];
    expect(huge.tracks.length).toBe(20_000);
    cost(short);
    // A hundred times the moves. If it looked through them all, this would be about a hundred times slower.
    expect(cost(huge)).toBeLessThan(20 * Math.max(2, cost(short)));
    expect(position(huge, huge.duration, "block3")![0]).toBeCloseTo(((2500 - 1) % 9) + 1);
  });

  it("takes a cascade far too long to spread into one call", () => {
    const many = Array.from({ length: 200_000 }, (_, i) => cue(`c${i}`));
    expect(cuesBetween(parallel(...many.slice(0, 50_000)), 0, 1, true)).toHaveLength(50_000);
    const one = { ...parallel(), cues: many.map((_, i) => ({ t: i / 1000, name: "x" })), duration: 200 };
    expect(parallel(one, one).cues).toHaveLength(400_000);
    expect(sequence(one, one).duration).toBe(400);
  });
});

describe("scenes under stress", () => {
  const random = (rand: () => number): Scene =>
    ["a", "b", "c", "d", "e", "f"]
      .filter(() => rand() < 0.6)
      .map((id): Entity => {
        const transform = { position: [Math.floor(rand() * 3), 0, 0] as Vec3 };
        return rand() < 0.5 ? { id, kind: "solid", size: [1, 1, 1], transform } : { id, kind: "beacon", transform };
      });

  it("tells the renderer exactly what changed, however many scenes go by between drawings", () => {
    const rand = mulberry32(4);
    const runtime = new ViewportRuntime({ id: "v", scene: [] });
    const drawn = new Map<string, Entity>();
    for (let n = 0; n < 3000; n++) {
      const scene = random(rand);
      runtime.update({ id: "v", scene });
      if (rand() < 0.02) {
        runtime.resetDiff();
        drawn.clear();
      }
      if (rand() < 0.6) continue;
      const diff = runtime.takeDiff();
      for (const id of diff?.removed ?? []) drawn.delete(id);
      for (const e of diff?.added ?? []) {
        expect(drawn.has(e.id)).toBe(false);
        drawn.set(e.id, e);
      }
      for (const e of diff?.updated ?? []) {
        expect(drawn.get(e.id)?.kind).toBe(e.kind);
        drawn.set(e.id, e);
      }
      expect(Object.fromEntries(drawn)).toEqual(Object.fromEntries(scene.map((e) => [e.id, e])));
    }
  });

  it("keeps something attached to what it follows, through moves, scene changes and the end", () => {
    const scene = (x: number): Scene => [
      solidFrom("block", standingBox({ x, y: 0 })),
      { id: "name", kind: "label", text: "P1", attachTo: "block", transform: { position: [0, 2, 0] } },
      { id: "lost", kind: "label", text: "?", attachTo: "nobody", transform: { position: [7, 0, 0] } },
    ];
    const stage = new StageRuntime();
    const next = (x: number, timeline?: Timeline) => stage.update([{ id: "v", scene: scene(x), timeline }]);
    next(0);
    const v = stage.viewports.get("v")!;
    const at = (id: string) => place(v.entities.get(id)!, v.overrides.get(id));
    const check = () => {
      expect(at("name").position[0]).toBeCloseTo(at("block").position[0]);
      expect(at("name").position[1]).toBeCloseTo(at("block").position[1] + 2);
      expect(at("name").opacity).toBeCloseTo(at("block").opacity);
      expect(at("lost").position).toEqual([7, 0, 0]);
    };
    v.tick(0, 1);
    check();
    next(
      1,
      sequence(slide("block", standingBox({ x: 0, y: 0 }), "east"), fall("block", standingBox({ x: 1, y: 0 }), "east")),
    );
    for (let i = 0; i < 100; i++) {
      v.tick(1 / 60, 1);
      check();
    }
    next(5); // no timeline
    v.tick(1 / 60, 1);
    check();
    expect(at("name").position[0]).toBeCloseTo(5);
  });

  it("frames and projects any scene without ever giving up a number", () => {
    const rand = mulberry32(6);
    for (let n = 0; n < 500; n++) {
      const scene = random(rand);
      const bounds = sceneBounds(scene);
      const aspect = pick(rand, [0.01, 0.5, 1, 3, 100]);
      const view = fitView({ yaw: rand() * 720 - 360, pitch: rand() * 180 - 90, projection: pick(rand, ["perspective", "orthographic"]) }, bounds, aspect); // prettier-ignore
      for (const v of [view.halfHeight, ...view.target, ...(project(view, aspect, view.target) ?? [])])
        expect(Number.isFinite(v)).toBe(true);
    }
  });
});

describe("shapes, paths and picking", () => {
  it("turns every face of the prism outward, and counts its edges", () => {
    for (const face of PRISM.faces) {
      const middle = face.reduce<number[]>(
        (sum, i) => sum.map((n, k) => n + PRISM.vertices[i][k] / face.length),
        [0, 0, 0],
      );
      expect(outward(PRISM, face).reduce((sum, n, k) => sum + n * middle[k], 0)).toBeGreaterThan(0);
    }
    expect(edgesOf(PRISM)).toHaveLength(9); // V - E + F = 6 - 9 + 5 = 2
  });

  it("draws the part of a path between its tail and its progress, around corners", () => {
    const path: PathEntity = { id: "p", kind: "path", points: [[0, 0, 0], [2, 0, 0], [2, 0, 2]] }; // prettier-ignore
    const length = (o: { progress?: number; tail?: number }) =>
      pathSegments(path, place(path, o)).reduce(
        (sum, [a, b]) => sum + Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]),
        0,
      );
    expect(length({})).toBeCloseTo(4);
    expect(length({ progress: 0 })).toBeCloseTo(0);
    expect(length({ progress: 0.75 })).toBeCloseTo(3);
    expect(length({ progress: 0.75, tail: 0.25 })).toBeCloseTo(2);
    expect(length({ progress: 0.2, tail: 0.8 })).toBeCloseTo(0);
  });

  it("picks the nearest corner of a solid from every side, and never one hidden behind another", () => {
    const corners = [-1, 1].flatMap((x) => [-1, 1].flatMap((y) => [-1, 1].map((z): Vec3 => [x, y, z])));
    const scene = corners.map((p, i): Entity => ({ id: `${i}`, kind: "solid", shape: "sphere", size: [0.5, 0.5, 0.5], transform: { position: p }, pickable: true })); // prettier-ignore
    const panel = { x: 100, y: 50, width: 600, height: 400 };
    const rand = mulberry32(8);
    for (let n = 0; n < 300; n++) {
      const view = fitView(
        { projection: "perspective", yaw: rand() * 360, pitch: rand() * 160 - 80 },
        sceneBounds(scene),
        1.5,
      );
      const seen = corners.map((p) => project(view, 1.5, p)!);
      seen.forEach((p, i) => {
        const [x, y] = [100 + ((p[0] + 1) / 2) * 600, 50 + ((1 - p[1]) / 2) * 400];
        const hit = Number(pickEntity(view, panel, x, y, scene));
        // Either this one, or one in front of it.
        if (hit !== i) expect(seen[hit][2]).toBeLessThan(p[2]);
      });
    }
    expect(pickEntity(fitView({}, sceneBounds(scene), 1.5), { ...panel, width: 0 }, 0, 0, scene)).toBeNull();
  });
});
