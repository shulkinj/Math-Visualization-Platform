import { describe, expect, it } from "vitest";
import { defaultsOf } from "../core/params";
import { HostSession } from "./hostSession";
import type { ToPlayer } from "./messages";
import { PlayerSession } from "./playerSession";
import { loadGame } from "./registry";
import { memoryStorage, until } from "./testing/memory";
import { createHostTransport, createPlayerTransport, webSocketWire } from "./transport";
import { startNodeRelay } from "../../relay/node";
import { applyPatch, diffView } from "./viewDelta";

describe("sending only what changed", () => {
  it("adds up to the new view, whatever changed", () => {
    const map = "a".repeat(200);
    const before = { map, list: [1, 2], same: { x: 1 }, gone: true, short: "abc" };
    const after = {
      map: `b${map.slice(1, 150)}ccc${map.slice(153)}`,
      list: [1, 3],
      same: { x: 1 },
      short: "abd",
      now: null,
    };
    const patch = diffView(before, after);
    expect(applyPatch(before, patch)).toEqual(after);
    expect(patch).toEqual({ set: { list: [1, 3], short: "abd", now: null }, drop: ["gone"], edit: { map: [[0, "b"], [150, "ccc"]] } }); // prettier-ignore
    expect(diffView(after, after)).toEqual({});
  });
  it("sends a string whole when most of it changed or its length did", () => {
    expect(diffView({ m: "ab".repeat(50) }, { m: "ba".repeat(50) })).toEqual({ set: { m: "ba".repeat(50) } });
    expect(diffView({ m: "a".repeat(99) }, { m: "a".repeat(98) })).toEqual({ set: { m: "a".repeat(98) } });
  });
  it("works through a real relay, after a refresh and after a missed message", async () => {
    const def = await loadGame("half-plane-land-grab");
    const relay = await startNodeRelay({ port: 0, host: "127.0.0.1" });
    const wire = webSocketWire(`ws://127.0.0.1:${relay.port}`);
    const sent: ToPlayer[] = [];
    const host = new HostSession({ transport: createHostTransport(wire), nameMode: "custom", seed: 5, onSend: (_, m) => void sent.push(m) }); // prettier-ignore
    const storage = memoryStorage();
    const sessions: PlayerSession[] = [];
    const join = async () => {
      const p = new PlayerSession(createPlayerTransport(wire, host.code, storage));
      sessions.push(p);
      await p.connect();
      return p;
    };
    try {
      await host.open();
      const a = await join();
      a.submitName("Ada One");
      await until(() => host.named.length === 1);
      host.start(def, defaultsOf(def.config), 0, { count: 7, skill: "mixed" });
      const upToDate = (p: PlayerSession) => () => {
        const now = host.inspect(p.transport.playerId);
        return !!now && JSON.stringify(Object.entries(p.state?.view ?? {}).sort()) === JSON.stringify(Object.entries(JSON.parse(JSON.stringify(def.viewForPlayer(now.state, p.transport.playerId))) as object).sort()); // prettier-ignore
      };
      await until(upToDate(a), "the first view");
      host.skipPhase();
      await until(upToDate(a), "the changes");
      expect(sent.some((m) => m.k === "state" && m.s.changes && !m.s.view)).toBe(true);

      a.dispose();
      const b = await join();
      await until(upToDate(b), "a fresh page");

      // As if a message had gone missing.
      (b as unknown as { lastView: { n: number } }).lastView.n--;
      host.skipPhase();
      await until(upToDate(b), "the view again");
    } finally {
      for (const s of sessions) s.dispose();
      host.dispose();
      await relay.close();
    }
  });
});
