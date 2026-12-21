import { describe, expect, it } from "vitest";
import { describeSettings, linksAsText, loadSavedLinks } from "./savedLinks";
import type { ParamSchema } from "./types";

const schema: ParamSchema = {
  mode: {
    type: "select",
    label: "Mode",
    default: "a",
    options: ["a", "b"],
    optionLabels: { a: "Explore", b: "Multiply" },
  },
  n: { type: "number", label: "x² tiles", default: 1, min: 0, max: 2, step: 1 },
  grid: { type: "boolean", label: "Grid", default: true },
};

describe("saved links", () => {
  it("describes changed settings in words", () => {
    expect(describeSettings(schema, { mode: "b", n: 2, grid: false }, "all controls locked")).toBe(
      "Mode: Multiply · x² tiles: 2 · Grid: off · all controls locked",
    );
    expect(describeSettings(schema, {})).toBe("Default settings");
  });

  it("lists links one per line for pasting", () => {
    const l = (label: string, url: string) => ({ id: label, label, url, summary: "", savedAt: 0 });
    expect(linksAsText([l("Table 1", "u1"), l("Table 2", "u2")])).toBe("Table 1: u1\nTable 2: u2");
  });

  it("starts empty when storage isn't available", () => {
    expect(loadSavedLinks("anything")).toEqual([]);
  });
});
