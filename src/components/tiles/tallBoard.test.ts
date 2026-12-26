import { describe, expect, it } from "vitest";
import { X_TILES } from "../../core/tiles";
import { UNIT } from "./boardLayout";
import { tallBoard, trayRow, ZOOM_STEP } from "./tallBoard";

const PHONE = { w: 375, h: 480 };

describe("the board on an upright phone", () => {
  it("never puts anything in use off the board, however far in you zoom", () => {
    for (const inUse of [
      { w: 0, h: 0 },
      { w: 8, h: 7 },
      { w: 20.2, h: 12.7 },
      { w: 5, h: 25 },
    ])
      for (const px of [PHONE, { w: 320, h: 260 }, { w: 768, h: 800 }])
        for (const zoom of [0.1, 1, 10]) {
          const { build, scale } = tallBoard(px, inUse, { w: inUse.w + 2, h: inUse.h + 2 }, zoom);
          expect(build.w).toBeGreaterThanOrEqual(inUse.w - 1e-9);
          expect(build.h).toBeGreaterThanOrEqual(inUse.h - 1e-9);
          expect(build.x * scale).toBeGreaterThan(79);
        }
  });

  it("zooms both ways, and says when it can't", () => {
    const at = (zoom: number) => tallBoard(PHONE, { w: 5, h: 5 }, { w: 9, h: 8 }, zoom);
    expect(at(ZOOM_STEP).scale).toBeGreaterThan(at(1).scale);
    expect(at(1 / ZOOM_STEP).scale).toBeLessThan(at(1).scale);
    expect([at(1).canZoomIn, at(1).canZoomOut]).toEqual([true, true]);
    expect(at(100).canZoomIn).toBe(false);
    expect(at(0.01).canZoomOut).toBe(false);
  });

  it("fits the tray in one row that doesn't overlap", () => {
    for (const zoom of [0.1, 1, 10]) {
      const { tray } = tallBoard(PHONE, { w: 5, h: 5 }, { w: 9, h: 8 }, zoom);
      const items = trayRow(X_TILES, tray, 40);
      items.forEach((it, i) => {
        const next = items[i + 1]?.x ?? (tray.x + tray.w) * UNIT;
        expect(it.x + it.w + 40).toBeLessThanOrEqual(next + 1e-6);
        expect(it.y).toBeGreaterThanOrEqual(tray.y * UNIT - 1e-6);
      });
    }
  });
});
