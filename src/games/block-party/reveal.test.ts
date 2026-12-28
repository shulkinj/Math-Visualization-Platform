import { describe, expect, it } from "vitest";
import { layoutPanels, overridesAt, rollBox } from "../../core/engine3d";
import { panOf, PodMixer } from "./audio";
import { type BoardMap, type Block, DIRECTIONS, roll, standing } from "./board";
import { mapsFor } from "./maps";
import type { Trace } from "./pod";
import { type Mover, resolveTurn } from "./resolve";
import { buildTurnTimeline, dramaOf, newsOf } from "./reveal";
import { blockId, boxOf, podScene } from "./scene";

const map: BoardMap = {
  id: "t",
  rows: Array<string>(8).fill("........"),
  slots: [0, 1, 2, 3].map((i) => ({ start: { x: i * 2, y: 0 }, goal: { x: i * 2, y: 7 } })),
};
const at = (x: number, y: number, orient: Block["orient"] = "stand"): Block => ({ x, y, orient });
const play = (movers: Omit<Mover, "docks">[], points?: number): Trace => {
  const r = resolveTurn(map, movers.map((m) => ({ ...m, docks: true }))); // prettier-ignore
  return { turn: 3, ...r, steps: r.steps.map((s) => (s.end === "docked" ? { ...s, points, lap: 1 } : s)) };
};
const beats = (t: Trace) => buildTurnTimeline(t).beats.map((b) => b.name);
const cues = (t: Trace) => buildTurnTimeline(t).cues.map((c) => c.name);
const chain = () =>
  play([
    { slot: 0, at: at(1, 3, "lieY"), roll: "east" },
    { slot: 1, at: at(2, 3, "lieY"), roll: "east" },
    { slot: 2, at: at(4, 3, "lieY"), roll: "west" },
  ]);

describe("the reveal", () => {
  it("shows the arrows, then every roll at once", () => {
    const t = play([{ slot: 0, at: at(1, 3), roll: "east" }, { slot: 1, at: at(1, 5), roll: "north" }]); // prettier-ignore
    expect(beats(t)).toEqual(["arrows", "rolls"]);
    const lands = buildTurnTimeline(t).cues.filter((c) => c.name === "land");
    expect(lands).toHaveLength(2);
    expect(lands[0].t).toBe(lands[1].t);
  });

  it("bounces, then ripples to the ones behind", () => {
    const t = chain();
    expect(beats(t)).toEqual(["arrows", "bounces", "ripple 2"]);
    const bumps = buildTurnTimeline(t).cues.filter((c) => c.name === "bump");
    expect(bumps.map((c) => c.data)).toEqual([{ slot: 1, wave: 0 }, { slot: 2, wave: 0 }, { slot: 0, wave: 1 }]); // prettier-ignore
    expect(bumps[2].t).toBeGreaterThan(bumps[0].t);
    expect(buildTurnTimeline(t).effects.filter((e) => e.type === "burst")).toHaveLength(3);
    expect(dramaOf(t)).toBe("cascade");
  });

  it("tumbles a block that falls, and floats the points of one that docks", () => {
    const fell = play([{ slot: 0, at: at(0, 3), roll: "west" }]);
    expect(beats(fell)).toEqual(["arrows", "rolls", "falls"]);
    expect(cues(fell)).toContain("fall");
    expect(dramaOf(fell)).toBe("fall");
    const docked = play([{ slot: 1, at: at(2, 5, "lieY"), roll: "north" }], 5);
    expect(beats(docked)).toEqual(["arrows", "rolls", "docks"]);
    expect(cues(docked)).toEqual(["land", "dock"]);
    expect(dramaOf(docked)).toBe("dock");
    const scene = podScene({ map, seats: [0, 1].map((i) => ({ name: `N${i}`, drone: false, at: null })), last: docked }); // prettier-ignore
    expect(scene.find((e) => e.id === "score1")).toMatchObject({ kind: "label", text: "+5" });
  });

  it("drops a block back in, and is empty when nothing moves", () => {
    const t = play([{ slot: 0, at: null, roll: null }]);
    expect(beats(t)).toEqual(["spawns"]);
    expect(buildTurnTimeline(play([{ slot: 0, at: at(3, 3), roll: null }])).duration).toBe(0);
  });

  it("is over before the time a turn's clock allows for it", () => {
    const busy = play([
      { slot: 0, at: at(0, 3), roll: "west" },
      { slot: 1, at: at(2, 5, "lieY"), roll: "north" },
      { slot: 2, at: null, roll: null },
    ]);
    expect(buildTurnTimeline(busy).duration).toBeLessThanOrEqual(2.5);
  });

  it("ends with every block where the scene has it", () => {
    for (const orient of ["stand", "lieX", "lieY"] as const)
      for (const d of DIRECTIONS) {
        const from = at(3, 3, orient);
        const to = roll(from, d);
        expect(rollBox(boxOf(from), d).center).toEqual(boxOf(to).center);
        const tl = buildTurnTimeline(play([{ slot: 0, at: from, roll: d }]));
        const end = overridesAt(tl, tl.duration).get(blockId(0))!.position!;
        boxOf(to).center.forEach((n, i) => expect(end[i]).toBeCloseTo(n, 6));
      }
  });
});

it("says what happened, your own news first", () => {
  const names = (i: number) => ["Ava", "Ben", "Cam"][i];
  expect(newsOf(chain(), names, 0)[0]).toBe("Bumped by Ben");
  expect(newsOf(chain(), names)).toEqual(["Ava bumped Ben", "Ben bumped Cam"]);
  expect(newsOf(chain(), names, 2)).toEqual(["Bumped by Ben", "Ava bumped Ben"]);
  const t = play([{ slot: 0, at: at(0, 3), roll: "west" }, { slot: 1, at: at(2, 5, "lieY"), roll: "north" }], 4); // prettier-ignore
  expect(newsOf(t, names)).toEqual(["Ben docked +4", "Ava fell"]);
  expect(newsOf(t, names, 1)[0]).toBe("Docked +4");
  expect(newsOf(t, names, 0)[0]).toBe("Fell");
});

describe("the scene", () => {
  const board = mapsFor(4)[0];
  const seats = board.slots.map((s, i) => ({ name: `N${i}`, drone: i === 3, at: standing(s.start) }));
  const of = (over = {}) => podScene({ map: board, seats, mine: 0, ...over });
  const find = (scene: ReturnType<typeof podScene>, id: string) => scene.find((e) => e.id === id);

  it("makes your own block and goal stand out", () => {
    expect(find(of(), "name0")).toMatchObject({ text: "You" });
    expect(find(of(), "goal0")).toMatchObject({ height: 2.6 });
    expect(find(of(), "goal1")).toMatchObject({ height: 0.05 });
    expect(find(of(), "goal3")).toBeUndefined();
  });

  it("shows where planned moves would land, and warns of a fall", () => {
    const looks = DIRECTIONS.map((d) => of({ plan: [d] }));
    expect(looks.every((s) => find(s, "ghost0") && find(s, "mark0"))).toBe(true);
    expect(looks.some((s) => (find(s, "step0") as { text: string }).text === "This will fall")).toBe(true);
    expect(find(of({ plan: ["wait"] }), "ghost0")).toBeUndefined();
    expect(find(of({ mine: null, plan: ["east"] }), "mark0")).toBeUndefined();
  });
});

describe("sound with several pods", () => {
  it("puts each pod on its own side for one to four panels", () => {
    expect([1, 2, 3, 4].map((n) => Array.from({ length: n }, (_, i) => panOf(i, n)))).toEqual([
      [0],
      [-0.5, 0.5],
      [-0.5, 0.5, 0],
      [-0.5, 0.5, -0.5, 0.5],
    ]);
    for (const n of [1, 2, 3, 4]) expect(layoutPanels(n, 1600, 900, 6)).toHaveLength(n);
  });

  it("plays the pod in focus in full, and the others quietly and seldom", () => {
    const mix = new PodMixer();
    const pods = [1, 2, 3, 4];
    const hear = (cue: string, pod: number, now: number) => mix.hear(cue, pod, 1, pods, now);
    expect(hear("land", 1, 0)).toEqual({ sound: "roll", volume: 1, pan: 0 });
    expect(hear("land", 2, 0)).toBeNull();
    expect(hear("bump", 2, 0)).toMatchObject({ sound: "bump", pan: 0.5 });
    expect(hear("bump", 2, 0)).toBeNull();
    expect(hear("dock", 2, 499)).toBeNull();
    expect(hear("dock", 2, 500)?.volume).toBeLessThan(0.5);
    expect(hear("dock", 3, 500)?.pan).toBe(-0.5);
    expect(mix.hear("land", 7, null, [7], 0)?.volume).toBe(1);
    expect(hear("slide", 1, 0)).toBeNull();
  });
});
