import { describe, expect, it } from "vitest";
import { FIGURE_NUMBERS, PATTERNS } from "../../core/patterns";
import { initPainter, painterReducer, type PainterAction, type PainterState } from "./usePainter";

const figures = FIGURE_NUMBERS.map((n) => PATTERNS.arms.figure(n));
const run = (actions: PainterAction[], from: PainterState = initPainter(4)) => actions.reduce(painterReducer, from);
const circle: PainterAction = { type: "circle", figures };
const pick = (figure: number, ...keys: string[]): PainterAction => ({ type: "add", figure, keys });

describe("painter", () => {
  it("circles one group per figure and then clears the selection", () => {
    const s = run([pick(0, "0,0"), pick(1, "1,0", "2,0"), circle]);
    expect(s.now.bubbles.map((b) => b.map((x) => x.dots.length))).toEqual([[1], [2], [], []]);
    expect(s.selection.every((keys) => keys.size === 0)).toBe(true);
    expect(s.now.order).toEqual(["k1"]);
  });

  it("does nothing when nothing is selected", () => {
    const s = initPainter(4);
    expect(run([circle, { type: "delete-selected" }, { type: "undo" }], s)).toBe(s);
  });

  it("keeps kinds in the order they were first used", () => {
    const s = run([
      { type: "kind", kind: "k3" },
      pick(0, "0,0"),
      circle,
      { type: "kind", kind: "k1" },
      pick(0, "1,0"),
      circle,
    ]);
    expect(s.now.order).toEqual(["k3", "k1"]);
    expect(run([pick(0, "0,0"), { type: "delete-selected" }], s).now.order).toEqual(["k1"]);
  });

  it("recolors a group when the same dots are circled again", () => {
    const s = run([pick(0, "0,0"), circle, { type: "kind", kind: "k2" }, pick(0, "0,0"), circle]);
    expect(s.now.bubbles[0].map((b) => b.kind)).toEqual(["k2"]);
  });

  it("undoes, redoes, and loads a saved painting as the same object", () => {
    const one = run([pick(0, "0,0"), circle]);
    const cleared = run([{ type: "clear" }], one);
    expect(cleared.now.bubbles.flat()).toEqual([]);
    expect(run([{ type: "undo" }], cleared).now).toBe(one.now);
    expect(run([{ type: "undo" }, { type: "redo" }], cleared).now).toBe(cleared.now);
    expect(run([{ type: "load", painting: one.now }], cleared).now).toBe(one.now);
  });
});
