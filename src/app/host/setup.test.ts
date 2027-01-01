import { describe, expect, it } from "vitest";
import type { ParamSchema } from "../../core/types";
import { GENRES } from "../../multiplayer/genres";
import { listGames, loadGame } from "../../multiplayer/registry";
import { setupOf } from "./setup";

describe("a game's page", () => {
  for (const { id, ...meta } of listGames())
    it(`${id} can be played alone and with a class, and names options that exist`, async () => {
      const def = await loadGame(id);
      const options = def.config as ParamSchema;
      const { config = {}, leaveOut = {} } = meta.solo ?? {};
      for (const key of [...meta.mainOptions, ...Object.keys(config), ...Object.keys(leaveOut)])
        expect(options, `no option "${key}"`).toHaveProperty(key);
      expect(meta.mainOptions.length).toBeLessThanOrEqual(4);
      expect(GENRES.map((g) => g.name)).toEqual(expect.arrayContaining([...meta.genres]));

      const alone = setupOf(def, "alone");
      if (meta.solo?.bots === 0) expect(alone.range).toEqual([0, 0]);
      else expect(alone.bots.count).toBeGreaterThan(0);
      expect(1 + alone.range[0]).toBeGreaterThanOrEqual(meta.minPlayers);
      const together = setupOf(def, "class");
      expect(together.bots.count).toBe(0);
      expect(together.range[1]).toBeGreaterThan(0);
      for (const s of [alone, together]) {
        expect(Object.keys(s.main).length).toBeGreaterThan(0);
        // The page has its own choices for bots.
        expect({ ...s.main, ...s.more }).not.toHaveProperty("bots");
        expect({ ...s.main, ...s.more }).not.toHaveProperty("botSkill");
      }
    });

  it("gives someone alone no timer and no choices that need a teacher, and keeps the rest", async () => {
    const def = await loadGame("slope-snipers");
    const chosen = { ruleset: "fleet", events: "host" };
    const counts = { alone: 99, class: 2, skill: "hard" } as const;
    const alone = setupOf(def, "alone", chosen, counts);
    expect(alone.values).toMatchObject({ ruleset: "fleet", timer: "off", events: "off" });
    expect(alone.more.events).toMatchObject({ options: ["off", "random"] });
    expect(alone.bots).toEqual({ count: 7, skill: "hard" });
    const together = setupOf(def, "class", chosen, counts);
    expect(together.values).toMatchObject({ ruleset: "fleet", timer: "120", events: "host" });
    expect(together.bots).toEqual({ count: 2, skill: "hard" });
    expect(setupOf(def, "alone", { timer: "60" }).values.timer).toBe("60");
  });

  it("has no bots for someone alone in a puzzle, whatever was chosen for a class", async () => {
    const def = await loadGame("block-party");
    const alone = setupOf(def, "alone", {}, { alone: 5, class: 5 });
    expect(alone.bots.count).toBe(0);
    expect(alone.values).toMatchObject({ mode: "clockwork", minutes: 0 });
    expect(setupOf(def, "class", {}, { class: 5 }).bots.count).toBe(5);
  });

  it("runs the teacher's steps by itself for someone alone", async () => {
    const def = await loadGame("half-plane-land-grab");
    expect(setupOf(def, "class").more).toHaveProperty("autoAdvance");
    const alone = setupOf(def, "alone");
    expect(alone.more).not.toHaveProperty("autoAdvance");
    expect(alone.values.autoAdvance).toBe(true);
  });

  it("counts the bots in what it says before starting", async () => {
    const def = await loadGame("half-plane-land-grab");
    expect(setupOf(def, "class").notes(1).join()).toContain("nobody to compete with");
    expect(setupOf(def, "class", {}, { class: 3 }).notes(1).join()).not.toContain("nobody to compete with");
  });
});
