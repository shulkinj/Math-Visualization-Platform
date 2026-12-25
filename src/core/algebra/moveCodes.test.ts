import { expect, it } from "vitest";
import {
  addCode,
  canonKey,
  codeOf,
  globalOptions,
  itemOptions,
  parseEquation,
  playCode,
  rat,
  readMoveCode,
  scaleCode,
  type Equation,
} from ".";

const parse = (s: string): Equation => {
  const r = parseEquation(s);
  if (!r.ok) throw new Error(r.error);
  return r.eq;
};

it.each(["3x + 2x + 4 = 10", "2(x + 3) - 4 = 14", "x/3 + 2 = 6 - x", "-2x - 6 = 4", "5(x - 1) = 10"])(
  "every move on %s can be saved and played again on a fresh copy",
  (text) => {
    const eq = parse(text);
    const options = [
      ...globalOptions(eq).map((o) => ({ o, id: null as string | null })),
      ...(["left", "right"] as const).flatMap((s) =>
        eq[s].flatMap((i) => itemOptions(eq, s, i.id).map((o) => ({ o, id: i.id as string | null }))),
      ),
    ];
    expect(options.length).toBeGreaterThan(2);
    for (const { o, id } of options) {
      const code = readMoveCode(JSON.parse(JSON.stringify(codeOf(eq, o.key, id))));
      expect(code, o.key).not.toBeNull();
      expect(canonKey(playCode(parse(text), code!)!.result), o.key).toBe(canonKey(o.run().result));
    }
  },
);

it("plays free moves, and refuses impossible ones", () => {
  const eq = parse("2x + 3 = 11");
  expect(canonKey(playCode(eq, addCode("c", rat(-3)))!.result)).toBe(canonKey(parse("2x = 11 - 3")));
  expect(canonKey(playCode(eq, scaleCode("mul", rat(2)))!.result)).toBe(canonKey(parse("4x + 6 = 22")));
  // Pointless, but the activity lets students do them, so a saved path can hold them.
  expect(canonKey(playCode(eq, scaleCode("div", rat(1)))!.result)).toBe(canonKey(eq));
  expect(playCode(eq, addCode("c", rat(0)))).not.toBeNull();
  expect(playCode(eq, scaleCode("mul", rat(0)))).toBeNull();
  expect(playCode(eq, { do: "item", side: "left", at: 9, key: "across" })).toBeNull();
  expect(playCode(eq, { do: "whole", key: "nonsense" })).toBeNull();
});

it("reads only well-formed moves", () => {
  for (const bad of [
    null,
    5,
    "add",
    {},
    { do: "add", kind: "x", n: 1, d: 0 },
    { do: "item", side: "up", at: 0, key: "a" },
  ])
    expect(readMoveCode(bad)).toBeNull();
  expect(readMoveCode({ do: "whole", key: "swap", extra: "x" })).toEqual({ do: "whole", key: "swap" });
});
