import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { memoryStorage, until } from "../src/multiplayer/testing/memory";
import {
  createHostTransport,
  createPlayerTransport,
  sameBrowserWire,
  webSocketWire,
  type HostTransport,
  type OpenWire,
  type PlayerTransport,
  type PresenceEvent,
  type Transport,
} from "../src/multiplayer/transport";
import { startNodeRelay, type NodeRelay } from "./node";

/**
 * One scripted session, run over every transport. `npm run test:worker` sets WORKER_RELAY to add the
 * Cloudflare Worker, running locally in wrangler.
 */
const workerUrl = process.env.WORKER_RELAY;
let relay: NodeRelay;

beforeAll(async () => {
  relay = await startNodeRelay({ port: 0, host: "127.0.0.1", staticDir: join(import.meta.dirname, "no-such-dir") });
});
afterAll(() => relay.close());

const kinds: [string, () => OpenWire][] = [
  ["BroadcastChannel", () => sameBrowserWire(memoryStorage())],
  ["Node ws", () => webSocketWire(`ws://127.0.0.1:${relay.port}`)],
];
if (workerUrl) kinds.push(["Cloudflare Worker", () => webSocketWire(workerUrl)]);

function record(t: Transport) {
  const messages: [from: string, data: unknown][] = [];
  const events: PresenceEvent[] = [];
  t.onMessage((d, from) => messages.push([from, d]));
  t.onPresence((e) => events.push(e));
  return { messages, events, has: (e: PresenceEvent) => events.some((x) => JSON.stringify(x) === JSON.stringify(e)) };
}

describe.each(kinds)("the same session over %s", (_name, makeWire) => {
  const open: Transport[] = [];
  const track = <T extends Transport>(t: T): T => (open.push(t), t);
  afterAll(() => open.forEach((t) => t.close()));

  let wire: OpenWire;
  let host: HostTransport;
  let hostLog: ReturnType<typeof record>;
  const seats = [memoryStorage(), memoryStorage()];
  let players: PlayerTransport[];
  let logs: ReturnType<typeof record>[];

  it("opens a room, and students join", async () => {
    wire = makeWire();
    host = track(createHostTransport(wire));
    hostLog = record(host);
    await host.connect();
    players = seats.map((s) => track(createPlayerTransport(wire, host.code, s)));
    logs = players.map(record);
    for (const p of players) await p.connect();
    expect(new Set(players.map((p) => p.playerId)).size).toBe(2);
    for (const p of players) await until(() => hostLog.has({ type: "player", id: p.playerId, status: "joined" }));
    expect(logs[0].has({ type: "host", online: true })).toBe(true);
  });

  it("carries messages both ways, to the right people, in order", async () => {
    for (let i = 0; i < 10; i++) players[0].send({ n: i });
    players[1].send("hello é ∑");
    await until(() => hostLog.messages.length === 11);
    expect(hostLog.messages.filter(([from]) => from === players[0].playerId).map(([, d]) => d)).toEqual(
      Array.from({ length: 10 }, (_, n) => ({ n })),
    );
    expect(hostLog.messages).toContainEqual([players[1].playerId, "hello é ∑"]);
    host.send({ for: "zero" }, players[0].playerId);
    host.send({ for: "one" }, players[1].playerId);
    await until(() => logs[0].messages.length && logs[1].messages.length);
    expect(logs.map((l) => l.messages)).toEqual([[["", { for: "zero" }]], [["", { for: "one" }]]]);
  });

  it("gives a refreshed student their seat back", async () => {
    const id = players[0].playerId;
    players[0].close();
    await until(() => hostLog.has({ type: "player", id, status: "offline" }));
    players[0] = track(createPlayerTransport(wire, host.code, seats[0]));
    logs[0] = record(players[0]);
    await players[0].connect();
    expect(players[0].playerId).toBe(id);
    await until(() => hostLog.has({ type: "player", id, status: "online" }));
  });

  it("refuses a locked room, a wrong code and a wrong key", async () => {
    host.setLocked(true);
    host.send("after the lock", players[0].playerId);
    await until(() => logs[0].messages.length); // the lock has arrived, because messages stay in order
    await expect(createPlayerTransport(wire, host.code, null).connect()).rejects.toMatchObject({ code: "locked" });
    host.setLocked(false);
    const badKey = createHostTransport(wire, { code: host.code, key: "x".repeat(32) });
    if (_name !== "BroadcastChannel") {
      // (The same-browser relay lives in the host's own tab, so there it has no second host to refuse.)
      await expect(badKey.connect()).rejects.toMatchObject({ code: "bad-key" });
      const other = host.code === "BBBB" ? "CCCC" : "BBBB";
      await expect(createPlayerTransport(wire, other, null).connect()).rejects.toMatchObject({ code: "no-room" });
    }
  });

  it("lets the teacher refresh, while students wait", async () => {
    const saved = { code: host.code, key: host.key };
    host.close();
    // Over BroadcastChannel the relay goes away with the host's tab, so students see a dropped link instead.
    await until(() =>
      logs.every((l) => l.has({ type: "host", online: false }) || l.has({ type: "link", state: "reconnecting" })),
    );
    players[1].send("sent while the teacher was away");
    host = track(createHostTransport(wire, saved));
    hostLog = record(host);
    await host.connect();
    expect([...host.seats.keys()].sort()).toEqual(players.map((p) => p.playerId).sort());
    await until(() => logs.every((l) => l.events.at(-1)?.type !== "ended" && backOnline(l.events)), "students back");
    players[0].send("still here");
    await until(() => hostLog.messages.some(([from, d]) => from === players[0].playerId && d === "still here"));
  });

  it("kicks one student and ends the room for the rest", async () => {
    const id = players[0].playerId;
    host.kick(id);
    await until(() => logs[0].has({ type: "ended", why: "kicked" }));
    await until(() => hostLog.has({ type: "player", id, status: "left" }));
    host.endRoom();
    await until(() => logs[1].has({ type: "ended", why: "ended" }));
    await until(() => hostLog.has({ type: "ended", why: "ended" }));
  });
});

/** The latest news about the teacher is good, and so is our own link. */
function backOnline(events: PresenceEvent[]): boolean {
  const lastHost = events.filter((e) => e.type === "host").at(-1);
  const lastLink = events.filter((e) => e.type === "link").at(-1);
  return lastHost?.type === "host" && lastHost.online && (lastLink?.type !== "link" || lastLink.state === "online");
}

const rawHello = (url: string, headers: Record<string, string>) =>
  new Promise<string>((resolve, reject) => {
    import("ws").then(({ WebSocket: Ws }) => {
      const ws = new Ws(url, { headers });
      ws.on("open", () => (ws.close(), resolve("open")));
      ws.on("unexpected-response", (_req, res) => resolve(String(res.statusCode)));
      ws.on("error", reject);
    }, reject);
  });

describe("Node server", () => {
  it("only talks to pages from its own address", async () => {
    const at = `127.0.0.1:${relay.port}`;
    expect(await rawHello(`ws://${at}/relay/BCDF`, { origin: `http://${at}` })).toBe("open");
    expect(await rawHello(`ws://${at}/relay/BCDF`, { origin: "https://elsewhere.example" })).toBe("403");
    expect(await rawHello(`ws://${at}/relay/AEIO`, {})).toBe("404");
  });

  it("says what to do when the site isn't built", async () => {
    const res = await fetch(`http://127.0.0.1:${relay.port}/`);
    expect(res.status).toBe(503);
    expect(await res.text()).toContain("npm run build");
  });

  it("forgets rooms nobody is in", async () => {
    await until(() => relay.rooms() === 0);
  });
});

describe.runIf(workerUrl)("Cloudflare Worker", () => {
  const http = (path: string, headers = {}) => fetch(workerUrl!.replace("ws", "http") + path, { headers });

  it("serves the site and the relay from one address", async () => {
    expect(await (await http("/")).text()).toContain('id="root"');
    expect((await http("/relay/AEIO")).status).toBe(404);
    expect((await http("/relay/BCDF")).status).toBe(426);
  });

  it("only talks to pages from its own address", async () => {
    expect(await rawHello(`${workerUrl}/relay/BCDF`, { origin: workerUrl!.replace("ws", "http") })).toBe("open");
    expect(await rawHello(`${workerUrl}/relay/BCDF`, { origin: "https://elsewhere.example" })).toBe("403");
  });
});

describe("Node server's files", () => {
  it("serves the site and nothing outside it", async () => {
    const root = join(import.meta.dirname, "..");
    const r = await startNodeRelay({ port: 0, host: "127.0.0.1", staticDir: root });
    try {
      const get = (path: string) => fetch(`http://127.0.0.1:${r.port}${path}`);
      const home = await get("/");
      expect(home.headers.get("content-type")).toContain("text/html");
      expect(await home.text()).toContain('id="root"');
      expect((await get("/%2e%2e%2f%2e%2e%2fetc/passwd")).status).toBe(404);
      expect((await get("/src")).status).toBe(404);
    } finally {
      await r.close();
    }
  });
});
