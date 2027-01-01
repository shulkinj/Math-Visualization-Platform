import { describe, expect, it } from "vitest";
import { loadGame } from "../../multiplayer/registry";
import { setupOf } from "./practice";

describe("practicing with bots from the setup page", () => {
  it("is offered for every game, and starts off", async () => {
    for (const id of ["slope-snipers", "fake-equivalents", "half-plane-land-grab"]) {
      const def = await loadGame(id);
      const off = setupOf(def);
      expect(off.practicing).toBe(false);
      expect({ ...off.schema, ...off.botSchema }).toHaveProperty("practice");
      expect(setupOf(def, { practice: true }).practicing).toBe(true);
    }
  });

  it("gives Slope Snipers bots, no timer, and no choices that need a teacher", async () => {
    const def = await loadGame("slope-snipers");
    expect(setupOf(def).values.timer).toBe("120");
    const s = setupOf(def, { practice: true, ruleset: "fleet", events: "host", bots: 99, botLevel: "hard" });
    expect(s.values).toMatchObject({ ruleset: "fleet", timer: "off", events: "off" });
    expect(s.schema.events).toMatchObject({ options: ["off", "random"] });
    expect(s.bots).toBe((def.podSize?.(s.values as never) ?? 0) - 1);
    expect(s.level).toBe("hard");
    expect(setupOf(def, { practice: true, timer: "60" }).values.timer).toBe("60");
  });

  it("has no bots to choose in a game one person plays alone", async () => {
    const s = setupOf(await loadGame("block-party"), { practice: true });
    expect(s).toMatchObject({ practicing: true, bots: 0, values: { mode: "clockwork", minutes: 0 } });
    expect(Object.keys(s.botSchema)).toEqual(["practice"]);
  });

  it("goes back to a class game once a student has joined", async () => {
    const s = setupOf(await loadGame("slope-snipers"), { practice: true }, true);
    expect(s).toMatchObject({ practicing: false, bots: 0, botSchema: {}, values: { timer: "120" } });
  });
});
