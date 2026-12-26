import { describe, expect, it } from "vitest";
import type { HalfPlane } from "../../core/math";
import { boundaryIn, boundaryPoints, boxShape, clipToAll, discShape, drawnPlane, type XY } from "./halfPlaneShape";

const plane = (stake: [number, number], rise: number, run: number, side: 1 | -1, boundary: HalfPlane["boundary"]) =>
  ({ stake, dir: { rise, run }, side, boundary }) satisfies HalfPlane;
const area = (s: readonly XY[]) =>
  Math.abs(s.reduce((n, p, i) => n + p[0] * s[(i + 1) % s.length][1] - s[(i + 1) % s.length][0] * p[1], 0) / 2);

describe("half-plane shapes", () => {
  it("shade the side the inequality means", () => {
    const above = clipToAll(boxShape(4), [drawnPlane(plane([0, 2], 0, 1, 1, "solid"))]);
    expect(area(above)).toBeCloseTo(16);
    expect(Math.min(...above.map((p) => p[1]))).toBeCloseTo(2);
    const left = clipToAll(boxShape(4), [drawnPlane(plane([1, 0], 1, 0, 1, "solid"))]);
    expect(Math.max(...left.map((p) => p[0]))).toBeCloseTo(1);
  });
  it("cut a wedge from two planes, and nothing from two that miss", () => {
    const wedge = [plane([0, 0], 0, 1, 1, "solid"), plane([0, 0], 1, 0, -1, "solid")].map(drawnPlane);
    expect(area(clipToAll(boxShape(4), wedge))).toBeCloseTo(16);
    const apart = [plane([0, 3], 0, 1, 1, "solid"), plane([0, -3], 0, 1, -1, "solid")].map(drawnPlane);
    expect(clipToAll(boxShape(4), apart)).toHaveLength(0);
  });
  it("find where the boundary crosses, or null", () => {
    const [a, b] = boundaryIn(discShape([0, 0], 3), drawnPlane(plane([0, 0], 1, 1, 1, "solid")))!;
    expect(Math.hypot(a[0] - b[0], a[1] - b[1])).toBeCloseTo(6, 1);
    expect(boundaryIn(discShape([0, 0], 3), drawnPlane(plane([0, 9], 0, 1, 1, "solid")))).toBeNull();
  });
  it("fill boundary points for a solid line and leave them hollow for a dashed one", () => {
    const at = { center: [0, 0] as const, radius: 3 };
    const solid = boundaryPoints([plane([0, 1], 2, 1, 1, "solid")], 8, at);
    expect(solid.map((p) => p.at)).toEqual([[-1, -1], [0, 1]]); // prettier-ignore
    expect(solid.every((p) => p.included)).toBe(true);
    expect(boundaryPoints([plane([0, 1], 2, 1, 1, "dashed")], 8, at).some((p) => p.included)).toBe(false);
  });
  it("step by the slope in lowest terms", () => {
    expect(boundaryPoints([plane([0, 0], 2, 4, 1, "solid")], 4).map((p) => p.at)).toEqual([[-4, -2], [-2, -1], [0, 0], [2, 1], [4, 2]]); // prettier-ignore
  });
  it("leave out the part of a line that the other plane cuts off", () => {
    const planes = [plane([0, 0], 0, 1, 1, "solid"), plane([0, 0], 1, 0, -1, "dashed")];
    const points = boundaryPoints(planes, 2);
    expect(points).toContainEqual({ at: [1, 0], included: true });
    expect(points).toContainEqual({ at: [0, 0], included: false });
    expect(points.some((p) => p.at[0] < 0 || p.at[1] < 0)).toBe(false);
  });
});
