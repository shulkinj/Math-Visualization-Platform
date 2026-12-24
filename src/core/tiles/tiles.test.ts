import { describe, expect, it } from "vitest";
import {
  analyze,
  findFreeSpot,
  findRectangles,
  parseExample,
  parseExamples,
  L,
  P,
  sameRectangle,
  settle,
  snapPosition,
  stepPosition,
  withDisplay,
  X_TILES,
  XY_TILES,
  type Len,
  type Tile,
} from ".";

const lx = (x: number, c = 0): Len => L.len({ x, "1": c });
const k = (c: number): Len => L.len({ "1": c });
let n = 0;
const tile = (kind: string, x: Len, y: Len, rotated = false): Tile => ({
  id: `T${++n}`,
  kind,
  pos: { x, y },
  rotated,
  sign: 1,
});
const rect = (w: Len, h: Len) => ({ w, h });

/** x² + 5x + 6 as (x+2) wide by (x+3) tall: x² in the corner, 2 x-tiles standing up, 3 lying down, 2×3 units. */
function x2plus5xplus6(): Tile[] {
  const ts = [tile("x2", L.ZERO, L.ZERO)];
  for (let i = 0; i < 2; i++) ts.push(tile("x", lx(1, i), L.ZERO, true));
  for (let j = 0; j < 3; j++) ts.push(tile("x", L.ZERO, lx(1, j)));
  for (let i = 0; i < 2; i++) for (let j = 0; j < 3; j++) ts.push(tile("1", lx(1, i), lx(1, j)));
  return ts;
}

describe("len and poly", () => {
  it("multiplies sides into areas", () => {
    expect(P.equal(P.multiply(lx(1, 2), lx(1, 3)), P.fromCounts({ x2: 1, x: 5, "1": 6 }, X_TILES))).toBe(true);
    expect(P.toTex(P.multiply(lx(1, 2), lx(1, 3)), X_TILES.basis)).toBe("x^2+5x+6");
    const xy = P.multiply(L.len({ x: 1, y: 1 }), L.len({ x: 1, y: 2 }));
    expect(P.equal(xy, P.fromCounts({ x2: 1, xy: 3, y2: 2 }, XY_TILES))).toBe(true);
    expect(P.toTex(xy, XY_TILES.basis)).toBe("x^2+3xy+2y^2");
  });

  it("formats lengths and products", () => {
    expect(L.toTex(lx(2, 1))).toBe("2x+1");
    expect(L.toTex(lx(1, -3))).toBe("x-3");
    expect(L.toTex(L.ZERO)).toBe("0");
    expect(L.evaluate(lx(2, 1), { x: 5 })).toBe(11);
    expect(L.productTex(lx(1, 3), lx(1, 2))).toBe("(x+3)(x+2)");
    expect(L.productTex(k(2), lx(1, 2))).toBe("2(x+2)");
    expect(L.productTex(lx(1, 2), lx(1, 2))).toBe("(x+2)^2");
    expect(P.toTex(P.fromCounts({ x2: 2, x: 1, "1": 0 }, X_TILES), X_TILES.basis)).toBe("2x^2+x");
  });
});

describe("findRectangles", () => {
  const sides = (r: { w: Len; h: Len }) => [L.toTex(r.w), L.toTex(r.h)].sort();

  it("finds (x+2)(x+3) and nothing else for x² + 5x + 6", () => {
    const rs = findRectangles({ x2: 1, x: 5, "1": 6 }, X_TILES);
    expect(rs.map(sides)).toEqual([["x+2", "x+3"]]);
  });

  it("returns [] when no rectangle exists", () => {
    expect(findRectangles({ x2: 1, x: 5, "1": 7 }, X_TILES)).toEqual([]);
    expect(findRectangles({ x2: 1, x: 3, "1": 4 }, X_TILES)).toEqual([]);
  });

  it("handles squares, leading coefficients, and constant factors", () => {
    expect(findRectangles({ x2: 1, x: 4, "1": 4 }, X_TILES).map(sides)).toEqual([["x+2", "x+2"]]);
    expect(findRectangles({ x2: 2, x: 5, "1": 2 }, X_TILES).map(sides)).toEqual([["2x+1", "x+2"]]);
    // 2 by (x+2), and the thin 1 by (2x+4) strip.
    const strip = findRectangles({ x: 2, "1": 4 }, X_TILES);
    expect(strip.some((r) => sameRectangle(r, rect(k(2), lx(1, 2))))).toBe(true);
    expect(strip.map(sides)).toEqual([
      ["2", "x+2"],
      ["1", "2x+4"],
    ]);
  });

  it("works with two variables", () => {
    const rs = findRectangles({ x2: 1, xy: 3, y2: 2 }, XY_TILES);
    expect(rs.length).toBe(1);
    expect(sameRectangle(rs[0], rect(L.len({ x: 1, y: 1 }), L.len({ x: 1, y: 2 })))).toBe(true);
  });
});

describe("analyze", () => {
  it("accepts a correct x² + 5x + 6 rectangle", () => {
    const a = analyze(x2plus5xplus6(), X_TILES);
    expect(a.isRectangle).toBe(true);
    expect(a.ambiguous).toBe(false);
    expect(a.overlaps).toEqual([]);
    expect(sameRectangle(a.bbox!, rect(lx(1, 2), lx(1, 3)))).toBe(true);
    expect(P.isZero(a.missingArea)).toBe(true);
  });

  it("finds the gap when a tile is missing", () => {
    const a = analyze(x2plus5xplus6().slice(0, -1), X_TILES);
    expect(a.isRectangle).toBe(false);
    expect(P.toTex(a.missingArea)).toBe("1");
  });

  it("flags overlapping tiles", () => {
    const a = analyze([tile("x2", L.ZERO, L.ZERO), tile("1", k(2), k(2))], X_TILES);
    expect(a.overlaps.length).toBe(1);
    expect(a.isRectangle).toBe(false);
  });

  it("rejects an arrangement that only works when x is exactly 5", () => {
    // An x-strip on top of five 1-tiles in a row: a perfect 5 by 2 rectangle as drawn, but not if x = 4.4 or 6.1.
    const ts = [tile("x", L.ZERO, L.ZERO), ...[0, 1, 2, 3, 4].map((i) => tile("1", k(i), k(1)))];
    const a = analyze(ts, X_TILES);
    expect(a.ambiguous).toBe(true);
    expect(a.isRectangle).toBe(false);
    // With four 1-tiles it isn't a rectangle at any size, so it isn't ambiguous either.
    const four = analyze(ts.slice(0, -1), X_TILES);
    expect(four.isRectangle).toBe(false);
    expect(four.ambiguous).toBe(false);
  });

  it("accepts tiles that are flush, whatever position they were dropped at", () => {
    // A 1-tile dropped at "5 units" before the x-tile slid in beside it. It's flush, so it belongs at x.
    const a = analyze([tile("x", L.ZERO, L.ZERO), tile("1", k(5), L.ZERO)], X_TILES);
    expect(a.overlaps).toEqual([]);
    expect(a.isRectangle).toBe(true);
    expect(a.ambiguous).toBe(false);
    expect(L.toTex(a.bbox!.w)).toBe("x+1");
  });

  it("measures what's missing: x² and two 3-long strips leave 9 (completing the square)", () => {
    const ts = [tile("x2", L.ZERO, L.ZERO)];
    for (let i = 0; i < 3; i++) ts.push(tile("x", lx(1, i), L.ZERO, true), tile("x", L.ZERO, lx(1, i)));
    const a = analyze(ts, X_TILES);
    expect(sameRectangle(a.bbox!, rect(lx(1, 3), lx(1, 3)))).toBe(true);
    expect(P.toTex(a.missingArea)).toBe("9");
  });
});

describe("settle", () => {
  const units = (l: Len) => k(L.evaluate(l, { x: 5 }));
  /** A rectangle with these columns and rows, at plain unit positions: all the symbols are lost. */
  const build = (cols: string[], rows: string[]): Tile[] => {
    const out: Tile[] = [];
    let y: Len = L.ZERO;
    for (const r of rows) {
      let x: Len = L.ZERO;
      for (const c of cols) {
        const kind = c === "x" && r === "x" ? "x2" : c === "1" && r === "1" ? "1" : "x";
        out.push(tile(kind, units(x), units(y), kind === "x" && c === "1"));
        x = L.add(x, L.lenOf(c));
      }
      y = L.add(y, L.lenOf(r));
    }
    return out;
  };
  const orders = (l: Len): string[][] => {
    const p = L.pieces(l, X_TILES.basis);
    return p.map((_, i) => [...p.slice(i), ...p.slice(0, i)]);
  };

  it("recognises every true rectangle, even when all its positions are plain units", () => {
    for (const w of [lx(1, 1), lx(1, 3), lx(1, 6), lx(2, 1), lx(2, 4)])
      for (const h of [k(2), lx(1), lx(1, 2), lx(1, 5), lx(2, 1)])
        for (const cols of orders(w))
          for (const rows of orders(h)) {
            const a = analyze(build(cols, rows), X_TILES);
            expect(a.isRectangle, `${cols} by ${rows}`).toBe(true);
            expect(a.ambiguous).toBe(false);
            expect(L.equal(a.bbox!.w, w) && L.equal(a.bbox!.h, h)).toBe(true);
          }
  });

  it("recognises rectangles whose rows are in different orders", () => {
    // x then 1, over 1 then x.
    const ts = [tile("x", k(0), k(0)), tile("1", k(5), k(0)), tile("1", k(0), k(1)), tile("x", k(1), k(1))];
    expect(analyze(ts, X_TILES).isRectangle).toBe(true);
  });

  it("never moves anything as drawn, and holds a rectangle together as x changes", () => {
    const raw = build(["1", "x", "1", "x", "1"], ["1", "x", "1"]);
    const done = settle(raw, X_TILES);
    done.forEach((t, i) => {
      expect(L.evaluate(t.pos.x, { x: 5 })).toBe(L.evaluate(raw[i].pos.x, { x: 5 }));
      expect(L.evaluate(t.pos.y, { x: 5 })).toBe(L.evaluate(raw[i].pos.y, { x: 5 }));
    });
    for (let x = 4.2; x <= 5.8; x += 0.1) {
      const a = analyze(done, withDisplay(X_TILES, { x }));
      expect(a.overlaps).toEqual([]);
      expect(a.isRectangle).toBe(true);
    }
  });

  it("keeps loose tiles clear of the ones before them as x grows", () => {
    const ts = settle([tile("x2", k(0), k(0)), tile("1", k(5), k(2)), tile("x", k(7), k(0))], X_TILES);
    expect(ts.map((t) => L.toTex(t.pos.x))).toEqual(["0", "x", "x+2"]);
    expect(analyze(ts, withDisplay(X_TILES, { x: 5.8 })).overlaps).toEqual([]);
  });

  it("still catches x-tiles lying where they should stand", () => {
    // Five x-tiles stacked flat are drawn 5 by 5, like an x², but they are x by 5.
    const flat = [tile("x2", k(0), k(0)), ...[0, 1, 2, 3, 4].map((i) => tile("x", k(5), k(i)))];
    const a = analyze(flat, X_TILES);
    expect(a.ambiguous).toBe(true);
    // Drawn at another length, the mismatch shows, so there's no coincidence to explain.
    const b = analyze(settle(flat, X_TILES), withDisplay(X_TILES, { x: 5.4 }));
    expect(b.isRectangle).toBe(false);
    expect(b.ambiguous).toBe(false);
  });
});

describe("snapping", () => {
  const x2 = tile("x2", L.ZERO, L.ZERO);

  it("snaps to exact symbolic positions", () => {
    // A 1-tile dropped just past the right edge of the x² (drawn at 40 px per unit).
    const p = snapPosition([x2], { kind: "1", rotated: false }, { x: 208, y: 4 }, X_TILES, 12, { unitPx: 40 });
    expect(L.equal(p.x, L.len({ x: 1 }))).toBe(true);
    expect(L.equal(p.y, L.ZERO)).toBe(true);
  });

  it("lines up the far side too, and falls back to whole units", () => {
    // Right edge of a standing x-tile against the x²'s right edge: x - 1.
    const p = snapPosition([x2], { kind: "x", rotated: true }, { x: 158, y: 2 }, X_TILES, 12, { unitPx: 40 });
    expect(L.equal(p.x, lx(1, -1))).toBe(true);
    const far = snapPosition([x2], { kind: "1", rotated: false }, { x: 400, y: 400 }, X_TILES, 12, { unitPx: 40 });
    expect(far).toEqual({ x: k(10), y: k(10) });
  });

  it("prefers the anchor that fits for every x when two look the same", () => {
    // Five 1-tiles in a row end at "5", right where the x-tile above them ends at "x".
    // A 1-tile dropped there must snap to x, or it would overlap the x-tile at other sizes.
    const ones = [0, 1, 2, 3, 4].map((i) => tile("1", k(i), k(1)));
    const strip = tile("x", L.ZERO, L.ZERO);
    const p = snapPosition([...ones, strip], { kind: "1", rotated: false }, { x: 201, y: 1 }, X_TILES, 12, {
      unitPx: 40,
    });
    expect(L.equal(p.x, lx(1))).toBe(true);
    const placed = tile("1", p.x, p.y);
    expect(analyze([strip, placed], X_TILES).isRectangle).toBe(true);
  });

  it("steps to the next anchor with the arrow keys", () => {
    const one = tile("1", k(2), L.ZERO);
    expect(L.equal(stepPosition([x2, one], one, "right", X_TILES).x, k(3))).toBe(true);
    const near = tile("1", k(4), k(6));
    expect(L.equal(stepPosition([x2, near], near, "right", X_TILES).x, lx(1))).toBe(true);
  });

  it("finds a free spot next to what's placed", () => {
    const p = findFreeSpot([x2], { kind: "1", rotated: false }, X_TILES, { w: 20, h: 14 });
    expect(p && L.equal(p.x, lx(1)) && L.equal(p.y, L.ZERO)).toBe(true);
  });
});

describe("parseExample", () => {
  const counts = (src: string) => {
    const r = parseExample(src);
    return r.ok && r.kind === "poly" ? r.counts : null;
  };
  const sides = (src: string) => {
    const r = parseExample(src);
    return r.ok && r.kind === "product" ? L.productTex(r.w, r.h) : null;
  };

  it("reads polynomials as tile counts", () => {
    expect(counts("x^2+5x+6")).toEqual({ x2: 1, x: 5, "1": 6 });
    expect(counts("2x² + 7x + 3")).toEqual({ x2: 2, x: 7, "1": 3 });
    expect(counts("3x+6")).toEqual({ x2: 0, x: 3, "1": 6 });
  });

  it("reads products as the two sides of a frame", () => {
    expect(sides("(x+2)(x+3)")).toBe("(x+2)(x+3)");
    expect(sides("(2x + 1)(x + 2)")).toBe("(2x+1)(x+2)");
    expect(sides("2(x+3)")).toBe("2(x+3)");
    expect(sides("x(x+4)")).toBe("x(x+4)");
    expect(sides("(x+3)^2")).toBe("(x+3)^2");
  });

  it("explains what it can't use", () => {
    expect(parseExample("x^2-1")).toMatchObject({ ok: false, error: expect.stringContaining("negative") });
    expect(parseExample("(x+1)(x+2)(x+3)").ok).toBe(false);
    expect(parseExample("x^3").ok).toBe(false);
    expect(parseExample("y+2").ok).toBe(false);
  });

  it("splits a list", () => {
    expect(parseExamples("x^2+3x+2; (x+1)(x+4), 2x+4").map((r) => r.ok && r.kind)).toEqual(["poly", "product", "poly"]);
  });
});
