import { describe, expect, it } from "vitest";
import { listVisualizations } from "../registry";
import { SKILLS } from ".";
import { banChance, cases, examplesFor, setsOf, throughJson } from "./contract";

/**
 * What every practice file must do. It finds the files by itself, so a new activity is tested as soon as it has a
 * practice.ts, and fails until it has a practice.examples.ts too. An activity with neither is fine as it is.
 * contract.part*.test.ts check the problems themselves.
 */
banChance();

it("belongs to activities that exist", () => {
  const ids = listVisualizations().map((v) => v.id);
  expect(cases.length).toBeGreaterThan(0);
  for (const { id } of cases) expect(ids).toContain(id);
  for (const id of examplesFor.keys()) expect(cases.map((c) => c.id)).toContain(id);
});

it("is announced by each activity that has it, so teachers are offered it", () => {
  const announced = listVisualizations().filter((v) => v.practice);
  expect(announced.map((v) => v.id).sort()).toEqual(cases.map((c) => c.id).sort());
  for (const { id, practice } of cases) {
    const { levels, ways = 1 } = announced.find((v) => v.id === id)!.practice!;
    expect({ id, levels, ways }).toEqual({ id, levels: practice.levels.length, ways: practice.modes?.length ?? 1 });
  }
});

describe.each(cases)("practice for $id", ({ id, practice }) => {
  const example = examplesFor.get(id)!;

  it("comes with examples", () => expect(example, `add ${id}/practice.examples.ts`).toBeTruthy());

  it("names real skills, levels and mistakes", () => {
    expect(practice.skills.length).toBeGreaterThan(0);
    for (const s of practice.skills) expect(SKILLS).toHaveProperty([s]);
    expect(practice.levels.length).toBeGreaterThan(0);
    expect(new Set(practice.levels.map((l) => l.id)).size).toBe(practice.levels.length);
    for (const l of practice.levels) expect(l.label).toBeTruthy();
    for (const [key, words] of Object.entries(practice.mistakes)) {
      expect(key).toMatch(/^[a-z]+(-[a-z]+)*$/);
      expect(words.teacher).toBeTruthy();
    }
    expect(practice.tries === null || practice.tries >= 1).toBe(true);
  });

  const modes = practice.modes ?? [{ id: undefined, label: "practice", about: "-" }];

  it("has different modes, each explained", () => {
    expect(new Set(modes.map((m) => m.id)).size).toBe(modes.length);
    for (const m of modes) expect(m.label && m.about).toBeTruthy();
    // Without a mode, or with one that no longer exists, the first is used.
    const { id: level } = practice.levels[0];
    const first = practice.generate({ seed: 1, level, count: 2, mode: modes[0].id });
    for (const mode of [undefined, "gone"])
      expect(practice.generate({ seed: 1, level, count: 2, mode })).toEqual(first);
  });

  it("has an example of every mistake it names, and no others", () => {
    const seen = new Set<string>();
    for (const { mode, level } of setsOf(practice))
      for (let seed = 0; seed < 15; seed++)
        for (const problem of practice.generate({ seed, level, mode, count: 6 }))
          for (const { mistake } of example.wrong(problem)) if (mistake) seen.add(mistake);
    expect([...seen].sort()).toEqual(Object.keys(practice.mistakes).sort());
  }, 60_000);

  it("says what is surprisingly fast for every problem", () => {
    for (const { mode, level } of setsOf(practice))
      for (const problem of practice.generate({ seed: 1, level, mode, count: 6 })) {
        const [right, wrong] = [practice.quick(problem, true), practice.quick(problem, false)];
        expect(wrong).toBeGreaterThanOrEqual(2);
        expect(right).toBeGreaterThanOrEqual(wrong);
        // Someone good at this must not look suspicious.
        expect(right).toBeLessThan(30);
      }
  });

  it("copes with anything sent as a response", () => {
    const problem = practice.generate({ seed: 1, level: practice.levels[0].id, count: 1 })[0];
    const good = throughJson(example.solve(problem)) as Record<string, unknown>;
    const junk = [null, 0, "", "x", true, [], {}, [null], { answer: {} }, { moves: [{}] }, { moves: 3 }];
    for (const raw of [...junk, ...Object.keys(good).map((k) => ({ ...good, [k]: null }))])
      expect(practice.parseResponse(raw), JSON.stringify(raw)).toBeNull();
    // Extra parts are dropped, not stored.
    expect(JSON.stringify(practice.parseResponse({ ...good, extra: "x".repeat(10_000) }))).not.toContain("xxx");
  });
});
