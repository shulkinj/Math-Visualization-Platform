/**
 * What the class is told when something first appears. The words are fixed, but every example point is checked by the
 * same half-plane code that runs the game, so an explainer can't teach something the game would mark wrong.
 */
import { satisfiesAll, testPoint, toInequalityTex, toSystemTex, type HalfPlane } from "../../core/math";
import { discOf, inReach, type Point, type ZoneEvent } from "./map";
import type { MechanicId } from "./schedule";

export interface ExamplePoint {
  at: Point;
  inside: boolean;
}

export interface Beat {
  say: string;
  /** What the little map shows. */
  planes?: HalfPlane[];
  zone?: ZoneEvent["kind"];
  points?: ExamplePoint[];
  tex?: string;
}

export interface Intro {
  id: MechanicId;
  title: string;
  beats: [Beat, Beat, Beat];
  /** Room around the example: the map shows −size..size, with a claim reaching this far from the middle. */
  size: number;
  reach: number;
}

const EXAMPLE_REACH = 4;
const at = (planes: HalfPlane[], points: Point[]): ExamplePoint[] =>
  points.map((p) => ({ at: p, inside: satisfiesAll(planes, p) }));
function must(ok: boolean, what: string) {
  if (!ok) throw new Error(`The example for ${what} is wrong`);
}
const sizeOf = (planes: HalfPlane[]) =>
  discOf(EXAMPLE_REACH).filter((p) => inReach([0, 0], p, EXAMPLE_REACH) && satisfiesAll(planes, p)).length;

const MAKE: Record<MechanicId, () => Intro["beats"]> = {
  basics() {
    const big: HalfPlane = { stake: [0, -1], dir: { rise: 1, run: 1 }, side: 1, boundary: "solid" };
    const small: HalfPlane = { ...big, stake: [0, 2] };
    must(sizeOf([small]) < sizeOf([big]), "a tighter fence");
    return [
      { say: "Start from land you own. Your claim reaches the points inside the circle." },
      {
        say: "Build a fence: a point, a slope and a side. You claim the free points on that side.",
        planes: [big],
        tex: toInequalityTex(big),
        points: at([big], [[0, 3], [2, -3]]), // prettier-ignore
      },
      {
        say: `If two claims overlap, the tighter fence wins. This one claims ${sizeOf([small])} points, not ${sizeOf([big])}.`,
        planes: [small],
        tex: toInequalityTex(small),
      },
    ];
  },
  dashed() {
    const solid: HalfPlane = { stake: [0, 1], dir: { rise: 1, run: 1 }, side: 1, boundary: "solid" };
    const dashed: HalfPlane = { ...solid, boundary: "dashed" };
    const on: Point = [1, 2];
    must(testPoint(solid, on).inside && !testPoint(dashed, on).inside && testPoint(solid, on).onBoundary, "a boundary");
    return [
      {
        say: "A solid fence includes the points on the line.",
        planes: [solid],
        tex: toInequalityTex(solid),
        points: at([solid], [on]),
      },
      {
        say: "A dashed fence leaves them out.",
        planes: [dashed],
        tex: toInequalityTex(dashed),
        points: at([dashed], [on]),
      },
      {
        say: `Dashed is tighter: ${sizeOf([dashed])} points here, not ${sizeOf([solid])}. Solid gets the gem on the line.`,
        planes: [dashed],
        tex: toInequalityTex(dashed),
      },
    ];
  },
  slopes() {
    const h: HalfPlane = { stake: [-1, 0], dir: { rise: 3, run: 2 }, side: 1, boundary: "solid" };
    must(testPoint(h, [1, 3]).onBoundary, "rise and run");
    const flat: HalfPlane = { ...h, dir: { rise: -2, run: 5 } };
    return [
      { say: "Now every slope is open. Choose the rise and the run yourself, up to 6." },
      {
        say: "Up 3, right 2 gives a slope of 3/2.",
        planes: [h],
        tex: toInequalityTex(h),
        points: at([h], [[-1, 0], [1, 3]]), // prettier-ignore
      },
      { say: "Steeper, flatter or downhill: fit the fence to the land you want.", planes: [flat], tex: toInequalityTex(flat) }, // prettier-ignore
    ];
  },
  zones() {
    const flood: HalfPlane = { stake: [0, -1], dir: { rise: 0, run: 1 }, side: -1, boundary: "dashed" };
    const boom: HalfPlane = { stake: [2, 0], dir: { rise: 1, run: 0 }, side: -1, boundary: "solid" };
    must(satisfiesAll([flood], [0, -2]) && !satisfiesAll([flood], [0, -1]), "a flood");
    return [
      { say: "Each round, an inequality marks part of the map. Read it before you build." },
      {
        say: "In a flood, nothing can be claimed. This one starts just under the line.",
        planes: [flood],
        zone: "flood",
        tex: toInequalityTex(flood),
        points: at([flood], [[-2, -2], [-2, -1]]), // prettier-ignore
      },
      {
        say: "In a boom, every point you win is worth 2 more, for good.",
        planes: [boom],
        zone: "boom",
        tex: toInequalityTex(boom),
        points: at([boom], [[2, 1], [1, 1]]), // prettier-ignore
      },
    ];
  },
  wedge() {
    const one: HalfPlane = { stake: [0, 0], dir: { rise: 2, run: 1 }, side: -1, boundary: "solid" };
    const two: HalfPlane = { stake: [0, 0], dir: { rise: 1, run: 2 }, side: 1, boundary: "solid" };
    const wedge = [one, two];
    must(satisfiesAll(wedge, [2, 2]) && !satisfiesAll(wedge, [3, 0]) && satisfiesAll([one], [3, 0]), "a wedge");
    return [
      { say: "You may now build two fences.", planes: [one], tex: toInequalityTex(one) },
      {
        say: "A point has to be on the right side of both.",
        planes: wedge,
        tex: toSystemTex(wedge),
        points: at(wedge, [[2, 2], [3, 0]]), // prettier-ignore
      },
      { say: `Two fences make a much tighter claim: ${sizeOf(wedge)} points, not ${sizeOf([one])}.`, planes: wedge, tex: toSystemTex(wedge) }, // prettier-ignore
    ];
  },
};

const TITLE: Record<MechanicId, string> = {
  basics: "How to grab land",
  dashed: "Dashed fences",
  slopes: "Every slope",
  zones: "Floods and booms",
  wedge: "Wedges",
};

export const introFor = (id: MechanicId): Intro => ({
  id,
  title: TITLE[id],
  beats: MAKE[id](),
  size: 5,
  reach: EXAMPLE_REACH,
});
