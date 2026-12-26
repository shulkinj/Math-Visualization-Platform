import { describe, expect, it } from "vitest";
import type { Skill } from "./bots";
import { emptyReport, playGame } from "./sim";

// In a file of its own, so it runs alongside the others.
describe("balance", () => {
  it("sharp bots beat novices, and novices still grow, over 200 games", () => {
    const r = emptyReport();
    for (let seed = 0; seed < 200; seed++) playGame({ players: 6, seed, leaks: false }, r);
    const mean = (skill: Skill) => r.skills[skill].score / r.skills[skill].players;
    expect(mean("sharp")).toBeGreaterThan(mean("novice"));
    expect(mean("novice")).toBeGreaterThan(9);
  }, 60_000);
});
