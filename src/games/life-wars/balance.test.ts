import { describe, expect, it } from "vitest";
import { emptyReport, playGame } from "./sim";

// In a file of its own, so it runs alongside the others.
describe("balance", () => {
  it("testing ideas beats both luck and a memorized opening, and zones reach each other", () => {
    const r = emptyReport();
    for (let seed = 0; seed < 12; seed++) playGame({ players: 25, seed, leaks: false, config: { colors: "off" } }, r);
    const mean = (k: keyof typeof r.skills) => r.skills[k].held / r.skills[k].rounds;
    expect(mean("medium")).toBeGreaterThan(1.3 * mean("memorized"));
    expect(mean("medium")).toBeGreaterThan(1.3 * mean("random"));
    expect(mean("medium")).toBeGreaterThan(1.3 * mean("easy"));
    expect(mean("hard")).toBeGreaterThan(mean("medium"));
    expect(r.touched.yes / r.touched.of).toBeGreaterThan(0.5);
  }, 60_000);
});
