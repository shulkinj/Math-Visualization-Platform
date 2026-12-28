import { describe, expect, it } from "vitest";
import {
  bump,
  describeScene,
  diffScene,
  dock,
  type Entity,
  Governor,
  GOVERNOR,
  LADDER,
  ladderFor,
  place,
  rollAndSettle,
  rollBox,
  sample,
  sceneBounds,
  solidFrom,
  StageRuntime,
  standingBox,
  tileId,
  TIER_LEVEL,
  type TilesEntity,
  ViewportRuntime,
  type ViewportSpec,
} from "./index";

const box = standingBox({ x: 0, y: 0 });
const floor: TilesEntity = {
  id: "floor",
  kind: "tiles",
  kinds: { plain: { color: "#123456" }, goal: { label: "goal" } },
  tiles: [0, 1, 2].flatMap((x) => [0, 1, 2].map((y) => ({ x, y, kind: x === 2 && y === 2 ? "goal" : "plain" }))),
};
const spec = (id: string, more: Partial<ViewportSpec> = {}): ViewportSpec => ({
  id,
  scene: [floor, solidFrom("block", box)],
  ...more,
});

describe("viewports", () => {
  it("never affect each other", () => {
    const stage = new StageRuntime();
    const [a, b] = [rollAndSettle("block", box, "east"), bump("block", box, "north")];
    stage.update([spec("a", { timeline: a }), spec("b", { timeline: b })]);
    const [va, vb] = [stage.viewports.get("a")!, stage.viewports.get("b")!];
    vb.tick(0.1, 1);
    const before = structuredClone([...vb.overrides]);
    for (let i = 0; i < 20; i++) va.tick(0.05, 1);
    expect([...vb.overrides]).toEqual(before);
    expect(vb.playback!.time).toBeCloseTo(0.1);

    // Nor does a new scene or timeline for one of them, even though the other gets a new, equal object.
    const playing = vb.playback;
    vb.takeDiff();
    stage.update([
      spec("a", { scene: [floor], timeline: null }),
      { ...spec("b", { timeline: b }), scene: [{ ...floor }, solidFrom("block", { ...box })] },
    ]);
    expect(va.entities.has("block")).toBe(false);
    expect(vb.playback).toBe(playing);
    expect(vb.takeDiff()).toBeNull();
    vb.tick(0.05, 1);
    expect([...vb.overrides]).toEqual([...sample(b, vb.playback!.time).overrides]);
  });

  it("tag their cues, and say once when they finish", () => {
    const stage = new StageRuntime();
    stage.update([
      spec("a", { timeline: rollAndSettle("block", box, "east") }),
      spec("b", { timeline: bump("block", box, "north") }),
    ]);
    const log: string[] = [];
    for (let i = 0; i < 40; i++)
      for (const v of stage.viewports.values()) {
        const { cues, finished } = v.tick(0.05, 1);
        for (const c of cues) log.push(`${c.viewportId}:${c.name}`);
        if (finished) log.push(`${v.id} done`);
      }
    expect(log).toEqual(["b:bump", "b done", "a:land", "a done"]);
  });

  it("come and go, and must have different names", () => {
    const stage = new StageRuntime();
    stage.update([spec("a"), spec("b")]);
    expect(stage.update([spec("b")])).toEqual(["a"]);
    expect(() => stage.update([spec("b"), spec("b")])).toThrow();
  });

  it("have nothing to draw once everything is still", () => {
    const v = new ViewportRuntime(spec("a", { timeline: bump("block", box, "east") }));
    expect(v.tick(0.1, 1).changed).toBe(true);
    for (let i = 0; i < 30; i++) v.tick(0.1, 1);
    expect(v.tick(0.1, 1).changed).toBe(false);
    expect(v.tick(0.1, 2).changed).toBe(true);
    v.playback!.seek(0.1);
    expect(v.tick(0, 2).changed).toBe(true);
  });

  it("move the camera smoothly to a new place, follow, and stay inside their orbit", () => {
    const v = new ViewportRuntime(spec("a", { camera: { orbit: { yaw: 20, pitch: 10 } } }));
    v.tick(0.1, 1);
    v.orbitBy(500, 500);
    v.tick(0.1, 1);
    expect([v.view().yaw, v.view().pitch]).toEqual([20, 68]);
    v.update(spec("a", { camera: { yaw: 90, transition: 1 } }));
    v.tick(0.5, 1);
    expect(v.view().yaw).toBeCloseTo(55);
    v.tick(0.6, 1);
    expect(v.view().yaw).toBe(90);

    const moved = [floor, solidFrom("block", rollBox(box, "east"))];
    const follow = { follow: { entity: "block" }, transition: 0 };
    v.update(spec("a", { camera: follow }));
    v.tick(0.1, 1);
    v.update(spec("a", { camera: follow, scene: moved }));
    v.tick(0.1, 1);
    expect(v.view().target[0]).toBeGreaterThan(0.1);
    expect(v.view().target[0]).toBeLessThan(1);
    for (let i = 0; i < 60; i++) v.tick(0.1, 1);
    expect(v.view().target).toEqual([1.5, 0.5, 0]);
  });

  it("drop shakes and particles in calm mode, and carry on from the same moment", () => {
    const tl = dock("block", box);
    const v = new ViewportRuntime(spec("a", { timeline: tl }));
    v.tick(0.65, 1);
    expect(v.particles(100).length).toBe(1);
    expect(v.particles(5)[0].list).toHaveLength(5);
    const seen = v.overrides.get("block");
    v.setCalm(true);
    v.tick(0, 1);
    expect(v.particles(100)).toEqual([]);
    expect(v.overrides.get("block")!.position![1]).toBeCloseTo(seen!.position![1], 9);
    const shaken = new ViewportRuntime(spec("b", { timeline: bump("block", box, "east") }), true);
    const still = new ViewportRuntime(spec("c"));
    for (const x of [shaken, still]) x.tick(0.02, 1);
    expect(shaken.view()).toEqual(still.view());
  });
});

describe("scenes", () => {
  const block = solidFrom("block", box, { color: "#FFFFFF" });
  const mapOf = (list: Entity[]) => new Map(list.map((e) => [e.id, e]));

  it("report only what's different", () => {
    const label: Entity = { id: "label", kind: "label", text: "hi" };
    const diff = diffScene(mapOf([floor, block, label]), [
      structuredClone(floor),
      { ...block, material: { color: "#000000" } },
      { id: "new", kind: "beacon" },
    ]);
    expect([diff.added.map((e) => e.id), diff.updated.map((e) => e.id), diff.removed]).toEqual([
      ["new"],
      ["block"],
      ["label"],
    ]);
    expect(() => diffScene(new Map(), [block, block])).toThrow();
  });

  it("join up changes made between two drawings", () => {
    const v = new ViewportRuntime({ id: "a", scene: [floor, block] });
    v.takeDiff();
    v.update({ id: "a", scene: [floor, { id: "x", kind: "beacon" }] });
    v.update({ id: "a", scene: [floor, { id: "x", kind: "beacon", radius: 2 }, { ...block, visible: false }] });
    const diff = v.takeDiff()!;
    expect(diff.removed).toContain("block");
    expect(diff.updated).toEqual([]);
    expect(diff.added).toEqual([
      { id: "x", kind: "beacon", radius: 2 },
      { ...block, visible: false },
    ]);
  });

  it("put timeline changes on top", () => {
    expect(place(block, { opacity: 0.5 })).toMatchObject({ opacity: 0.5, position: box.center });
    expect(place({ ...block, visible: false }, { opacity: 0.5 }).opacity).toBe(0);
  });

  it("know their size, and describe themselves", () => {
    expect(sceneBounds([floor, block])).toEqual({ min: [-0.5, 0, -2.5], max: [2.5, 2, 0.5] });
    expect(sceneBounds([block])).toEqual({ min: [-0.5, 0, -0.5], max: [0.5, 2, 0.5] });
    expect(describeScene([floor, block])).toBe("A 3 by 3 board with 1 goal tile. 1 block, at (0, 0).");
    expect(tileId("floor", { x: 1, y: 2 })).toBe("floor/1,2");
  });
});

describe("quality", () => {
  const run = (g: Governor, ms: number, frames: number) =>
    Array.from({ length: frames }, () => g.frame(ms)).filter((x) => x !== null);
  const BIG = GOVERNOR.window * 1000;

  it("gives up particles, then shadows, resolution and smooth edges", () => {
    const changed = LADDER.slice(1).map((q, i) =>
      (["particles", "shadows", "dpr", "antialias"] as const).filter((k) => q[k] !== LADDER[i][k]),
    );
    expect(changed).toEqual([["particles"], ["shadows"], ["dpr"], ["dpr"], ["antialias"]]);
    expect(ladderFor(1)).toHaveLength(4);
    expect(ladderFor(3)).toHaveLength(6);
  });

  it("steps down when slow and stops at the bottom", () => {
    const g = new Governor(6, TIER_LEVEL.medium);
    expect(run(g, 40, BIG)).toEqual(["down", "down"]);
    expect(g.level).toBe(5);
  });

  it("steps up only after several good windows", () => {
    const g = new Governor(6, 3);
    expect(run(g, 16.7, GOVERNOR.settle + GOVERNOR.window * (GOVERNOR.patience - 1))).toEqual([]);
    expect(run(g, 16.7, GOVERNOR.window)).toEqual(["up"]);
  });

  it("leaves things alone in between, and ignores a hiccup", () => {
    expect(run(new Governor(6, 3), 21, BIG)).toEqual([]);
    const g = new Governor(6, 0);
    for (let i = 0; i < 2000; i++) expect(g.frame(i % 45 === 0 ? 400 : 16)).toBeNull();
  });

  it("doesn't flap when the next level up is just too much", () => {
    const g = new Governor(6, 3);
    let changes = 0;
    // Ten minutes at 60 frames a second, on a computer that can manage level 3 but not 2.
    for (let i = 0; i < 36000; i++) if (g.frame(g.level < 3 ? 30 : 16.7)) changes++;
    expect(changes).toBeGreaterThan(2);
    expect(changes).toBeLessThan(16);
    expect(g.level).toBe(3);
  });

  it("gives up on 3D only when the cheapest level is hopeless for a while", () => {
    const g = new Governor(6, 5);
    expect(run(g, 40, 2000)).toEqual([]);
    expect(run(g, 150, GOVERNOR.window * 2)).toEqual([]);
    expect(run(g, 150, GOVERNOR.window * 2)).toContain("fallback");
  });
});
