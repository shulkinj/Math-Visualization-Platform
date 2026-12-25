import { describe, expect, it } from "vitest";
import { playThrough } from "../../multiplayer/testing/playthrough";
import game from "./index";

describe("the template game", () => {
  it("plays from start to finish and keeps every platform rule", () => {
    for (let seed = 0; seed < 20; seed++) {
      const a = playThrough(game, { seed, players: 2 + (seed % 5) });
      expect(playThrough(game, { seed, players: 2 + (seed % 5) })).toEqual(a);
    }
  });
});
