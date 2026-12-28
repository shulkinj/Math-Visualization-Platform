import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { streamFor } from "../core/math";
import { loadGame } from "./registry";
import { SoloGame } from "./soloGame";
import { toyGame } from "./testing/toyGame";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

const start = async (config: object = {}) => {
  const def = await loadGame("slope-snipers");
  const solo = new SoloGame({ def, config: { timer: "off", tutorial: false, ...config }, bots: { count: 3, skill: "medium" }, seed: 5 }); // prettier-ignore
  solo.run();
  return solo;
};
const lock = { type: "lock", round: 1, rise: 1, run: 1 };
interface View {
  phase: string;
  round: number;
  players: { id: string; done: boolean }[];
}

describe("playing alone", () => {
  it("has the bots choose by themselves, then waits for the person", async () => {
    const solo = await start({ rounds: 1 });
    const view = () => solo.view as View;
    vi.advanceTimersByTime(60_000);
    expect(view().phase).toBe("aim");
    expect(
      view()
        .players.filter((p) => p.done)
        .map((p) => p.id),
    ).toEqual(["bot1", "bot2", "bot3"]);
    solo.act(lock);
    expect(view().phase).toBe("replay");
    vi.advanceTimersByTime(60_000);
    expect(solo.finished).toBe(false);
    solo.act({ type: "ready", round: 1 });
    expect(solo.finished).toBe(true);
    expect(solo.standings).toHaveLength(4);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("can be stopped and started again, as when React remounts a page", async () => {
    const solo = await start();
    solo.stop();
    expect(vi.getTimerCount()).toBe(0);
    solo.run();
    solo.run();
    vi.advanceTimersByTime(3000);
    solo.act(lock);
    expect((solo.view as View).phase).toBe("replay");
  });

  it("ignores nonsense, and gives the person a seat with its own name", async () => {
    const solo = await start();
    const before = solo.getVersion();
    solo.act({ type: "win" });
    expect(solo.getVersion()).toBe(before);
    expect(new Set(solo.players.map((p) => p.name)).size).toBe(4);
    expect(solo.players.slice(1).every((p) => p.name.endsWith(" Bot"))).toBe(true);
  });

  it("falls back to the simulator's bots for a game without its own", () => {
    const solo = new SoloGame({ def: toyGame, config: {}, bots: { count: 2, skill: "easy" }, seed: 1 });
    solo.run();
    const before = solo.getVersion();
    vi.advanceTimersByTime(5000);
    expect(solo.getVersion()).toBeGreaterThan(before);
    solo.stop();
  });
});

describe("playing alone with a game's own bots", () => {
  /** Only what the person does is played here. Everything else has to happen by itself. */
  for (const id of ["half-plane-land-grab", "fake-equivalents"])
    it(`${id} runs from start to finish with nobody at the teacher's controls`, async () => {
      const def = await loadGame(id);
      const solo = new SoloGame({
        def,
        config: { autoAdvance: true, rounds: 2 },
        bots: { count: 3, skill: "medium" },
        seed: 3,
      });
      solo.run();
      const rng = streamFor("me", 1);
      const seen = new Set<string>();
      for (let s = 0; s < 1200 && !solo.finished; s++) {
        seen.add(solo.phase.label);
        const mine: unknown = solo.phase.choosing ? def.botAction(solo.view, rng) : null;
        if (mine) solo.act(mine);
        // The last screen waits, so there's time to look at it.
        if (solo.phase.endsAt === null) solo.skip();
        vi.advanceTimersByTime(1000);
      }
      expect(solo.finished).toBe(true);
      expect(seen.size).toBeGreaterThan(3);
      expect(vi.getTimerCount()).toBe(0);
    });

  it("moves on soon after the person is done, and can't skip their turn", async () => {
    const def = await loadGame("half-plane-land-grab");
    const solo = new SoloGame({
      def,
      config: { autoAdvance: true },
      bots: { count: 3, skill: "medium" },
      seed: 4,
    });
    solo.run();
    while (!solo.phase.choosing) solo.skip();
    solo.skip();
    expect(solo.phase.choosing).toBe(true);
    solo.act(def.botAction(solo.view, streamFor("me", 1)));
    vi.advanceTimersByTime(12_000);
    expect(solo.phase.choosing).toBe(false);
    solo.stop();
  });

  it("passes on what the game says to the person", async () => {
    const def = await loadGame("half-plane-land-grab");
    const solo = new SoloGame({ def, config: {}, bots: { count: 3, skill: "medium" }, seed: 4 });
    while (!solo.phase.choosing) solo.skip();
    const { claim } = def.botAction(solo.view, streamFor("me", 1)) as { claim: { planes: unknown[] } };
    solo.act({ type: "lock", round: 1, claim: { ...claim, planes: [claim.planes[0], claim.planes[0]] } });
    expect(solo.note?.text).toBe("One fence only this round.");
  });
});
