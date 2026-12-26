import { describe, expect, it } from "vitest";
import { chebyshev, placeClusters, placeSpaced } from "./placement";
import { mulberry32 } from "./random";

const apart = (ps: readonly (readonly [number, number])[], least: number) =>
  ps.every((p, i) => ps.slice(i + 1).every((q) => chebyshev(p, q) >= least));

describe("spaced placement", () => {
  it("keeps the distance, stays on the board and repeats with the seed", () => {
    for (let seed = 0; seed < 50; seed++) {
      const go = () => placeSpaced({ count: 12, half: 12, spacing: 4, rng: mulberry32(seed) })!;
      const out = go();
      expect(out).toHaveLength(12);
      expect(apart(out, 4)).toBe(true);
      expect(out.every((p) => chebyshev(p, [0, 0]) <= 12)).toBe(true);
      expect(go()).toEqual(out);
    }
  });
  it("fills a board to the brim, and says so when there's no room", () => {
    expect(placeSpaced({ count: 16, half: 6, spacing: 4, rng: mulberry32(1) })).toHaveLength(16);
    expect(placeSpaced({ count: 17, half: 6, spacing: 4, rng: mulberry32(1) })).toBeNull();
  });
  it("keeps clusters together", () => {
    const out = placeClusters({ sizes: [3, 3, 2], half: 12, spacing: 4, radius: 8, rng: mulberry32(2) })!;
    expect(out.map((c) => c.members.length)).toEqual([3, 3, 2]);
    expect(apart(out.flatMap((c) => c.members), 4)).toBe(true); // prettier-ignore
    for (const c of out) expect(c.members.every((m) => chebyshev(m, c.center) <= 8)).toBe(true);
  });
});
