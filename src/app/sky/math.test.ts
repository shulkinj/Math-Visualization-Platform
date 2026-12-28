import { describe, expect, test } from "vitest";
import * as m from "./math";
import type { V3 } from "./math";
import { DANCE_SECONDS, dance } from "./hopfDance";

const dist = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const near = (a: readonly number[], b: readonly number[], digits = 9) => a.forEach((x, i) => expect(x).toBeCloseTo(b[i]!, digits));
const ring = (n: number, f: (angle: number) => V3) => Array.from({ length: n }, (_, i) => f((m.TAU * i) / n));

/** How many times two loops are linked, by Gauss's integral. */
function linking(a: V3[], b: V3[]) {
  let sum = 0;
  a.forEach((p, i) => {
    const p2 = a[(i + 1) % a.length]!;
    b.forEach((q, j) => {
      const q2 = b[(j + 1) % b.length]!;
      const mid = [0, 1, 2].map((k) => (p[k]! + p2[k]! - q[k]! - q2[k]!) / 2) as V3;
      const [dp, dq] = [p2.map((x, k) => x - p[k]!) as V3, q2.map((x, k) => x - q[k]!) as V3];
      sum += m.dot(mid, m.cross(dp, dq)) / Math.hypot(...mid) ** 3;
    });
  });
  return sum / (4 * Math.PI);
}

test("belt trick: the frame never moves, the ball just spins, and only 720° undoes the belts", () => {
  const v: V3 = [0.3, -0.5, 0.8];
  for (const angle of [0.7, 3, 9]) {
    near(m.beltTurn(v, 1, angle), v);
    near(m.beltTurn(v, 0, angle), m.turn(v, [0, 0, 1], angle));
    near(m.beltTurn(v, 0.4, angle), m.beltTurn(v, 0.4, angle + 2 * m.TAU));
  }
  expect(dist(m.beltTurn(v, 0.5, 0), m.beltTurn(v, 0.5, m.TAU))).toBeGreaterThan(0.5);
});

test.each([["tesseract", m.tesseract(), 16, 32, 4], ["24-cell", m.cell24(), 24, 96, 8]] as const)("%s has the right corners and edges", (_, shape, corners, edges, each) => {
  expect(shape.points).toHaveLength(corners);
  expect(shape.edges).toHaveLength(edges);
  shape.points.forEach((p, i) => {
    expect(Math.hypot(...p)).toBeCloseTo(1, 9);
    expect(shape.edges.filter((e) => e.includes(i))).toHaveLength(each);
  });
});

describe("Möbius strip", () => {
  test("paper starts flat, and its ends meet after a half twist", () => {
    for (let a = 0; a <= m.TAU; a += 0.5) expect(m.paperStrip(a, 0.3, 0)[0]).toBeCloseTo(-1, 2);
    near(m.paperStrip(0, 0.3, 1), m.paperStrip(m.TAU, -0.3, 1));
    near(m.paperStrip(Math.PI, 0, 0.3), [-1, 0, 0]);
  });
  test("the strip has one edge, and two laps from its middle line to itself", () => {
    near(m.mobius(1, 0, 0), m.mobius(1 + Math.PI, 0, 0));
    expect(dist(m.mobius(1, 0.4, 0), m.mobius(1 + Math.PI, 0.4, 0))).toBeGreaterThan(0.5);
  });
  test("the cut band opens without passing through itself, and keeps its two full twists", () => {
    for (let u = 0; u <= 1; u += 0.1) {
      const [low, tip] = [m.lerp(0.05, 1.12, u), (u * Math.PI) / 2];
      const [a, b] = [low, low + 0.38].map((s) => ring(240, (h) => m.mobius(h, s, tip))) as [V3[], V3[]];
      a.forEach((p, i) => a.forEach((q, j) => {
        const apart = Math.min(Math.abs(i - j), 240 - Math.abs(i - j));
        if (apart > 20) expect(dist(p, q)).toBeGreaterThan(0.04);
      }));
      expect(Math.abs(linking(a, b))).toBeCloseTo(2, 1);
    }
  });
});

test("Klein bottle: closes with a flip, and its two halves mirror each other", () => {
  for (const v of [0, 1, 2.5]) {
    near(m.klein(0, v), m.klein(m.TAU, -v));
    const [x, y, z] = m.klein(1.1, v);
    near(m.klein(-1.1, Math.PI - v), [x, -y, -z]);
  }
});

test("pendulums drift apart and all come back together", () => {
  const angles = (t: number) => Array.from({ length: m.PENDULUMS }, (_, i) => m.pendulumAngle(i, t));
  expect(new Set(angles(0)).size).toBe(1);
  near(angles(m.PENDULUM_LOOP), angles(0));
  const half = angles(m.PENDULUM_LOOP / 2);
  half.forEach((x, i) => expect(x).toBeCloseTo(half[i % 2]!, 9)); // two groups, swinging opposite ways
  expect(half[0]).toBeCloseTo(-half[1]!, 9);
  // Length goes with the square of the period.
  expect(m.pendulumLength(36)).toBeCloseTo(1 / 4, 9);
});

describe("light", () => {
  /** Where neighboring rays cross, which traces the bright curve. */
  const crossing = (a: number, nearness: number) => {
    const [[p, q], [r, s]] = [m.circleRay(a, nearness), m.circleRay(a + 1e-5, nearness)];
    const [dx, dy, ex, ey] = [q[0] - p[0], q[1] - p[1], s[0] - r[0], s[1] - r[1]];
    const u = ((r[0] - p[0]) * ey - (r[1] - p[1]) * ex) / (dx * ey - dy * ex);
    return [p[0] + u * dx, p[1] + u * dy];
  };
  test("makes a cardioid from a lamp on the mirror, and a nephroid from one far away", () => {
    for (const a of [0.4, 1.3, 2.2]) {
      near(crossing(a, 1), [(2 * Math.cos(a) - Math.cos(2 * a)) / 3, (2 * Math.sin(a) - Math.sin(2 * a)) / 3], 3);
      near(crossing(a, 0), [(3 * Math.cos(a) - Math.cos(3 * a)) / 4, (3 * Math.sin(a) - Math.sin(3 * a)) / 4], 3);
    }
  });
  test("coming straight down on a parabola goes through its focus", () => {
    for (const x of [-0.9, 0.3, 0.8]) {
      const [[px, py], [dx, dy]] = [m.mirrorAt(x), m.mirrorRay(x, 0)];
      expect(py + (-px / dx) * dy).toBeCloseTo(m.FOCUS, 9);
    }
  });
});

test("Hopf: every two circles are linked exactly once", () => {
  const circle = (base: V3) => ring(300, (psi) => m.hopf(base, psi));
  const bases: V3[] = [[0.6, 0, 0.8], [0, 1, 0], [-0.8, 0, 0.6], [0.36, 0.48, -0.8]];
  const loops = bases.map(circle);
  loops.forEach((a, i) => loops.slice(i + 1).forEach((b) => expect(linking(a, b)).toBeCloseTo(linking(loops[0]!, loops[1]!), 1)));
  expect(Math.abs(linking(loops[0]!, loops[1]!))).toBeCloseTo(1, 1);
});

test("Hopf: the points stay on the sphere, and never jump", () => {
  let before = dance(0);
  for (let t = 0.05; t < DANCE_SECONDS * 1.2; t += 0.05) {
    const now = dance(t);
    now.forEach((p, i) => {
      expect(Math.hypot(...p)).toBeCloseTo(1, 6);
      expect(dist(p, before[i]!)).toBeLessThan(0.12);
    });
    before = now;
  }
});

test("Lorenz: two nearly equal starts stay together, then part, and neither flies away", () => {
  const [a, b] = [m.lorenz([-8, 8, 27], 6000), m.lorenz([-8.001, 8, 27], 6000)];
  expect(dist(a[400]!, b[400]!)).toBeLessThan(0.1);
  expect(Math.max(...a.map((p, i) => dist(p, b[i]!)))).toBeGreaterThan(20);
  expect(Math.max(...a.map((p) => Math.hypot(...p)))).toBeLessThan(70);
});

test("Mandelbrot: the middle never escapes, the outside does", () => {
  expect(m.escape(0, 0, 100)).toBe(-1);
  expect(m.escape(-1, 0.1, 100)).toBe(-1);
  expect(m.escape(1, 1, 100)).toBeGreaterThanOrEqual(0);
});
