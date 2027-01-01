import { expect, it } from "vitest";
import { placeNote } from "./place";

const screen = { width: 390, height: 800 };
const note = { width: 200, height: 60 };
const button = (left: number, top: number) => ({ left, top, width: 40, height: 40 });

it("sits above what it's about, in the middle", () => {
  expect(placeNote(button(180, 400), note, screen)).toEqual({ left: 100, top: 332 });
});

it("goes below when there's no room above", () => {
  expect(placeNote(button(180, 20), note, screen)).toEqual({ left: 100, top: 68 });
});

it("stays on the screen at every edge", () => {
  for (const left of [0, 350])
    for (const top of [0, 760]) {
      const at = placeNote(button(left, top), note, screen);
      expect(at.left).toBeGreaterThanOrEqual(8);
      expect(at.top).toBeGreaterThanOrEqual(8);
      expect(at.left + note.width).toBeLessThanOrEqual(382);
      expect(at.top + note.height).toBeLessThanOrEqual(792);
    }
});
