import { describe, expect, it } from "vitest";
import { mulberry32 } from "../core/math";
import { NAME_LENGTH } from "../core/nickname";
import { isClean } from "../core/wordFilter";
import { checkName, generateName, nameChoices } from "./names";
import { splitIntoPods } from "./pods";

describe("names", () => {
  it("generates names that fit and pass every check", () => {
    const rand = mulberry32(3);
    const seen = new Set<string>();
    for (let i = 0; i < 5000; i++) {
      const name = generateName(rand);
      seen.add(name);
      expect(name.length).toBeLessThanOrEqual(NAME_LENGTH.max);
      expect(checkName(name, "generated", [])).toEqual({ ok: true, name });
      expect(checkName(name, "custom", [])).toEqual({ ok: true, name });
    }
    expect(seen.size).toBeGreaterThan(1000);
    expect(new Set(nameChoices(rand, 6)).size).toBe(6);
  });

  it("keeps names unique, whatever the capitals", () => {
    expect(checkName("brave fox", "custom", ["Brave Fox"]).ok).toBe(false);
    expect(checkName("Brave Fox", "generated", ["Brave Fox"]).ok).toBe(false);
  });

  it("accepts only listed names in generated mode", () => {
    expect(checkName("Jacob", "generated", []).ok).toBe(false);
    expect(checkName("Brave Fox Extra", "generated", []).ok).toBe(false);
  });

  it("tidies and checks typed names", () => {
    expect(checkName("  Ana   Maria ", "custom", [])).toEqual({ ok: true, name: "Ana Maria" });
    expect(checkName("José", "custom", [])).toEqual({ ok: true, name: "José" });
    // Two students on one laptop.
    for (const pair of ["Ava & Ben", "Jasmine & Carlos"])
      expect(checkName(pair, "custom", [])).toEqual({ ok: true, name: pair });
    for (const bad of ["", "A", "x".repeat(17), "<b>hi</b>", "a\u202eb", "sh1thead", 7, null])
      expect(checkName(bad, "custom", []).ok, String(bad)).toBe(false);
  });
});

describe("word filter", () => {
  it.each(["Fuck", "sh1t", "s h i t", "f.u.c.k", "fuuuck", "a$$hole", "dick"])("blocks %s", (w) =>
    expect(isClean(w)).toBe(false),
  );
  it.each([
    "class",
    "Dickens",
    "grape",
    "Shiitake fan club",
    "bass player",
    "analysis",
    "x = 5",
    "peacock",
    "document",
    "a b c",
  ])("allows %s", (w) => expect(isClean(w)).toBe(true));
});

describe("pods", () => {
  const sizes = (n: number, max: number) =>
    splitIntoPods(
      Array.from({ length: n }, (_, i) => i),
      max,
    ).map((p) => p.length);

  it("splits a class evenly", () => {
    expect(sizes(30, 6)).toEqual([6, 6, 6, 6, 6]);
    expect(sizes(29, 6)).toEqual([6, 6, 6, 6, 5]);
    expect(sizes(7, 6)).toEqual([4, 3]);
    expect(sizes(3, 6)).toEqual([3]);
    expect(sizes(0, 6)).toEqual([]);
  });

  it("keeps everyone, once, with sizes that differ by at most one", () => {
    for (let n = 1; n <= 40; n++)
      for (let max = 1; max <= 8; max++) {
        const pods = splitIntoPods(
          Array.from({ length: n }, (_, i) => i),
          max,
        );
        expect(pods.flat()).toEqual(Array.from({ length: n }, (_, i) => i));
        const s = pods.map((p) => p.length);
        expect(Math.max(...s)).toBeLessThanOrEqual(max);
        expect(Math.max(...s) - Math.min(...s)).toBeLessThanOrEqual(1);
      }
  });
});
