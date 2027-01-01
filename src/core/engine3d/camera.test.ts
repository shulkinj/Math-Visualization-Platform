import { describe, expect, it } from "vitest";
import {
  add,
  axesOf,
  blendViews,
  type Bounds,
  type CameraSpec,
  cellToWorld,
  cross,
  directionToWorld,
  dot,
  fitView,
  focusLayout,
  followPoint,
  layoutPanels,
  panelAt,
  pickCell,
  positionOf,
  project,
  type Rect,
  rayThrough,
  meetPlane,
  screenDirToWorld,
  type ScreenDirection,
} from "./index";

const BOARD: Bounds = { min: [-0.5, 0, -11.5], max: [11.5, 1, 0.5] };
const corners = ({ min, max }: Bounds) =>
  [min[0], max[0]].flatMap((x) => [min[1], max[1]].flatMap((y) => [min[2], max[2]].map((z) => [x, y, z] as const)));

const SPECS: [string, CameraSpec][] = [
  ["tilted", {}],
  ["from above", { pitch: 90 }],
  ["turned", { yaw: 37 }],
  ["perspective", { projection: "perspective" }],
  ["wide, low perspective", { projection: "perspective", fov: 60, pitch: 25, yaw: 200 }],
];

describe("fitting a camera", () => {
  it.each(SPECS)("shows every corner inside the margin, and fills the panel: %s", (_, spec) => {
    for (const aspect of [0.6, 1, 16 / 9, 3]) {
      const view = fitView({ margin: 0.1, ...spec }, BOARD, aspect);
      const seen = corners(BOARD).map((p) => project(view, aspect, p)!);
      const reach = Math.max(...seen.flatMap(([x, y]) => [Math.abs(x), Math.abs(y)]));
      expect(reach).toBeLessThan(0.9 + 1e-6);
      expect(reach).toBeGreaterThan(0.9 - 0.02);
    }
  });

  it("gets closer to several boxes than to one around them all, and still shows them", () => {
    // A plus sign, turned: the corners of the box around it are empty.
    const box = (x: number, z: number, w: number, d: number): Bounds => ({ min: [x, 0, z], max: [x + w, 2, z + d] });
    const plus = [box(4, 0, 2, 10), box(0, 4, 10, 2)];
    const spec: CameraSpec = { yaw: 30, projection: "perspective", margin: 0.1 };
    const view = fitView(spec, plus, 1);
    expect(view.halfHeight).toBeLessThan(fitView(spec, box(0, 0, 10, 10), 1).halfHeight * 0.95);
    for (const p of plus.flatMap(corners))
      for (const n of project(view, 1, p)!.slice(0, 2)) expect(Math.abs(n)).toBeLessThan(0.9 + 1e-3);
  });

  it("zooms", () =>
    expect(fitView({ zoom: 2 }, BOARD, 1).halfHeight).toBeCloseTo(fitView({}, BOARD, 1).halfHeight / 2));

  it("looks north from the south at yaw 0, with east on the right", () => {
    const view = fitView({}, BOARD, 1);
    expect(positionOf(view)[2]).toBeGreaterThan(view.target[2]);
    expect(axesOf(view).right).toEqual([1, 0, -0]);
    const [a, b] = [cellToWorld({ x: 3, y: 3 }), cellToWorld({ x: 3, y: 4 })].map((p) => project(view, 1, p)!);
    expect(b[1]).toBeGreaterThan(a[1]);
  });

  it("has square axes at any angle", () => {
    for (const [yaw, pitch] of [
      [0, 90],
      [30, 45],
      [215, 10],
    ]) {
      // prettier-ignore
      const { right, up, forward } = axesOf({ yaw, pitch });
      cross(right, up).forEach((n, i) => expect(n).toBeCloseTo(-forward[i], 9));
      expect(dot(right, forward)).toBeCloseTo(0, 9);
    }
  });
});

describe("moving a camera", () => {
  it("follows at the same speed whatever the frame rate, without overshooting", () => {
    let [slow, fast] = [
      [0, 0, 0],
      [0, 0, 0],
    ] as [readonly [number, number, number], readonly [number, number, number]];
    for (let i = 0; i < 10; i++) slow = followPoint(slow, [10, 0, 0], 4, 0.05);
    for (let i = 0; i < 100; i++) fast = followPoint(fast, [10, 0, 0], 4, 0.005);
    expect(slow[0]).toBeCloseTo(fast[0], 9);
    expect(slow[0]).toBeGreaterThan(8);
    expect(slow[0]).toBeLessThan(10);
    expect(followPoint([0, 0, 0], [10, 0, 0], 0, 0.01)).toEqual([10, 0, 0]);
  });

  it("blends from one to the other, the short way around", () => {
    const a = fitView({ yaw: 350 }, BOARD, 1);
    const b = fitView({ yaw: 10, projection: "perspective" }, BOARD, 1);
    expect(blendViews(a, b, 0)).toBe(a);
    expect(blendViews(a, b, 1)).toBe(b);
    expect(blendViews(a, b, 0.5).yaw).toBeCloseTo(360);
  });
});

describe("arrow buttons", () => {
  it.each([
    [0, { up: "north", right: "east", down: "south", left: "west" }],
    [90, { up: "west", right: "north", down: "east", left: "south" }],
    [180, { up: "south", right: "west", down: "north", left: "east" }],
    [270, { up: "east", right: "south", down: "west", left: "north" }],
    [-90, { up: "east", right: "south", down: "west", left: "north" }],
    [30, { up: "north", right: "east", down: "south", left: "west" }],
  ] as const)("point the way they look at yaw %i", (yaw, expected) => {
    for (const [screen, world] of Object.entries(expected)) {
      expect(screenDirToWorld(screen as ScreenDirection, yaw)).toBe(world);
      // And that really is where it moves on the screen.
      const { right, up } = axesOf({ yaw, pitch: 60 });
      const d = directionToWorld(world);
      const along = { right: dot(d, right), left: -dot(d, right), up: dot(d, up), down: -dot(d, up) };
      expect(along[screen as ScreenDirection]).toBeGreaterThan(0.7);
    }
  });
});

describe("picking", () => {
  it.each(SPECS)("finds the cell drawn at each pixel: %s", (_, spec) => {
    const panel: Rect = { x: 120, y: 40, width: 640, height: 480 };
    const view = fitView(spec, BOARD, 640 / 480);
    for (let x = 0; x < 12; x++)
      for (let y = 0; y < 12; y++)
        for (const [dx, dy] of [
          [0, 0],
          [0.45, 0.45],
          [-0.45, 0.45],
        ]) {
          // prettier-ignore
          const [a, b] = project(view, 640 / 480, add(cellToWorld({ x, y }), [dx, 0, dy]))!;
          const px = panel.x + ((a + 1) / 2) * panel.width;
          const py = panel.y + ((1 - b) / 2) * panel.height;
          expect(pickCell(view, panel, px, py)).toEqual({ x, y });
        }
  });

  it("finds known cells looking straight down", () => {
    const view = { target: [0, 0, 0], yaw: 0, pitch: 90, halfHeight: 5, fov: 0 } as const;
    const panel = { x: 0, y: 0, width: 100, height: 100 };
    const at = (x: number, y: number) => pickCell(view, panel, x, y);
    expect([at(50, 50), at(70, 50), at(50, 20), at(5, 95)]).toEqual([
      { x: 0, y: 0 },
      { x: 2, y: 0 },
      { x: 0, y: 3 },
      { x: -4, y: -4 }, // -4.5, right on a line
    ]);
  });

  it("finds nothing in the sky", () => {
    const view = { target: [0, 0, 0], yaw: 0, pitch: 5, halfHeight: 5, fov: 60 } as const;
    expect(meetPlane(rayThrough(view, 1, 0, 0.9))).toBeNull();
    expect(pickCell(view, { x: 0, y: 0, width: 0, height: 0 }, 0, 0)).toBeNull();
  });
});

describe("panels", () => {
  const sizes = [[1920, 1080], [1366, 768], [1200, 500], [1000, 800], [800, 1200], [390, 844]]; // prettier-ignore

  function tidy(rects: Rect[], width: number, height: number, gap: number) {
    rects.forEach((a, i) => {
      expect(a.x).toBeGreaterThanOrEqual(-1e-6);
      expect(a.y).toBeGreaterThanOrEqual(-1e-6);
      expect(a.x + a.width).toBeLessThanOrEqual(width + 1e-6);
      expect(a.y + a.height).toBeLessThanOrEqual(height + 1e-6);
      expect(a.width * a.height).toBeGreaterThan(0);
      for (const b of rects.slice(i + 1)) {
        const across = Math.max(a.x, b.x) - Math.min(a.x + a.width, b.x + b.width);
        const down = Math.max(a.y, b.y) - Math.min(a.y + a.height, b.y + b.height);
        expect(Math.max(across, down)).toBeGreaterThanOrEqual(gap - 1e-6);
      }
    });
  }

  it("never overlap or leave the screen", () => {
    for (const [w, h] of sizes)
      for (let n = 1; n <= 4; n++) {
        const grid = layoutPanels(n, w, h, 8);
        expect(grid).toHaveLength(n);
        tidy(grid, w, h, 8);
        for (let i = 0; i < n; i++) {
          const rects = focusLayout(n, i, w, h, 8);
          tidy(rects, w, h, 8);
          const area = rects.map((r) => r.width * r.height);
          expect(Math.max(...area)).toBe(area[i]);
          if (n > 1) expect(area[i]).toBeGreaterThan(0.6 * w * h);
          for (const r of rects) {
            expect(r.width / r.height).toBeGreaterThan(0.33);
            expect(r.width / r.height).toBeLessThan(3);
          }
        }
      }
  });

  it("are arranged as described", () => {
    expect(layoutPanels(1, 100, 50, 10)).toEqual([{ x: 0, y: 0, width: 100, height: 50 }]);
    expect(layoutPanels(2, 210, 100, 10).map((r) => r.x)).toEqual([0, 110]);
    const triangle = layoutPanels(3, 210, 110, 10);
    expect(triangle.map((r) => [r.x, r.y])).toEqual([[0, 0], [110, 0], [55, 60]]); // prettier-ignore
    expect(layoutPanels(3, 1100, 500, 0).map((r) => r.y)).toEqual([0, 0, 0]);
    expect(layoutPanels(4, 210, 110, 10).map((r) => [r.x, r.y])).toEqual([[0, 0], [110, 0], [0, 60], [110, 60]]); // prettier-ignore
    expect(layoutPanels(0, 10, 10)).toEqual([]);
    expect(() => layoutPanels(5, 10, 10)).toThrow(RangeError);
    expect(() => focusLayout(3, 3, 10, 10)).toThrow(RangeError);
  });

  it("know which one was clicked", () => {
    const rects = layoutPanels(4, 210, 110, 10);
    expect([panelAt(rects, 5, 5), panelAt(rects, 150, 80), panelAt(rects, 105, 5)]).toEqual([0, 3, -1]);
  });
});
