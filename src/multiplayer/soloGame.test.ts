import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { listGames, loadGame } from "./registry";
import { SoloGame } from "./soloGame";
import { toyGame } from "./testing/toyGame";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

const start = async (config: object = {}) => {
  const def = await loadGame("slope-snipers");
  const solo = new SoloGame({ def, config: { timer: "off", tutorial: false, ...config }, bots: 3, level: "medium", seed: 5 }); // prettier-ignore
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
    const solo = new SoloGame({ def: toyGame, config: {}, bots: 2, level: "easy", seed: 1 });
    solo.run();
    const before = solo.getVersion();
    vi.advanceTimersByTime(5000);
    expect(solo.getVersion()).toBeGreaterThan(before);
    solo.stop();
  });

  it("is only offered with options that exist", async () => {
    for (const { id, solo } of listGames()) {
      if (!solo) continue;
      const { config } = await loadGame(id);
      for (const key of [...(solo.show ?? []), ...Object.keys(solo.config ?? {}), ...Object.keys(solo.leaveOut ?? {})])
        expect(config, `${id} has no option "${key}"`).toHaveProperty(key);
    }
  });
});
