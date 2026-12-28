import { afterEach, beforeAll, afterAll, describe, expect, it } from "vitest";
import { HostSession, readSnapshot, type HostOptions } from "../src/multiplayer/hostSession";
import type { ToPlayer } from "../src/multiplayer/messages";
import { PlayerSession } from "../src/multiplayer/playerSession";
import { memoryStorage, until } from "../src/multiplayer/testing/memory";
import { playThrough } from "../src/multiplayer/testing/playthrough";
import { toyGame, type ToyView } from "../src/multiplayer/testing/toyGame";
import { createHostTransport, createPlayerTransport, webSocketWire, type KeyValue } from "../src/multiplayer/transport";
import { startNodeRelay, type NodeRelay } from "./node";

/** The host and player sessions, talking through a real relay. */
let relay: NodeRelay;
beforeAll(async () => void (relay = await startNodeRelay({ port: 0, host: "127.0.0.1" })));
afterAll(() => relay.close());

/** With `npm run test:worker`, the same tests run against the Cloudflare Worker. */
const wire = () => webSocketWire(process.env.WORKER_RELAY ?? `ws://127.0.0.1:${relay.port}`);
const cleanup: (() => void)[] = [];
afterEach(() => cleanup.splice(0).forEach((f) => f()));

async function openHost(options: Partial<HostOptions> = {}) {
  const host = new HostSession({ transport: createHostTransport(wire()), nameMode: "custom", seed: 1, ...options });
  cleanup.push(() => host.dispose());
  await host.open();
  return host;
}

interface TestPlayer {
  session: PlayerSession;
  storage: KeyValue;
  /** Everything this player's browser was sent. */
  incoming: ToPlayer[];
  view(): ToyView;
}

async function connect(code: string, storage: KeyValue = memoryStorage()): Promise<TestPlayer> {
  const transport = createPlayerTransport(wire(), code, storage);
  const incoming: ToPlayer[] = [];
  transport.onMessage((d) => incoming.push(d as ToPlayer));
  const session = new PlayerSession(transport);
  cleanup.push(() => session.dispose());
  await session.connect();
  return { session, storage, incoming, view: () => session.state!.view as ToyView };
}

async function join(host: HostSession, name: string) {
  const p = await connect(host.code);
  p.session.submitName(name);
  await until(() => p.session.state?.name === name, `${name} to be named`);
  return p;
}

const stage = (p: TestPlayer, s: string) => until(() => p.session.state?.stage === s, `stage ${s}`);

describe("lobby", () => {
  it("names students, and says why a name won't do", async () => {
    const host = await openHost();
    await join(host, "Ana");
    const b = await connect(host.code);
    await stage(b, "name");
    b.session.submitName("ana");
    await until(() => b.session.state?.nameProblem === "Someone already has that name.");
    b.session.submitName("Ben");
    await stage(b, "lobby");
    expect(host.named.map((p) => p.name)).toEqual(["Ana", "Ben"]);
  });

  it("lets only its owner use an approved nickname, in a room of made-up names", async () => {
    let approved = [{ name: "Nova", pass: "p1" }];
    const host = await openHost({ nameMode: "generated", approved: () => approved });
    const [a, b] = [await connect(host.code), await connect(host.code)];
    await stage(a, "name");
    await stage(b, "name");
    b.session.submitName("Nova");
    await until(() => /someone's nickname/.test(b.session.state?.nameProblem ?? ""));
    b.session.submitName("Nova", "guess");
    await until(() => /screen doesn't have/.test(b.session.state?.nameProblem ?? ""));
    // One that isn't approved yet, then is, with the room already open.
    b.session.submitName("Comet", "p2");
    await until(() => b.session.state?.nameProblem !== undefined);
    a.session.submitName("Nova", "p1");
    await stage(a, "lobby");
    approved = [...approved, { name: "Comet", pass: "p2" }];
    b.session.submitName("Comet", "p2");
    await stage(b, "lobby");
    expect(host.named.map((p) => p.name)).toEqual(["Nova", "Comet"]);
    // Nobody else is ever sent a pass.
    expect(JSON.stringify([...a.incoming, ...b.incoming])).not.toMatch(/p1|p2/);
  });

  it("lets the teacher rename and kick", async () => {
    const host = await openHost();
    const a = await join(host, "Ana");
    const b = await join(host, "Ben");
    expect(host.rename(a.session.transport.playerId, "Ben")).toMatch(/already/);
    expect(host.rename(a.session.transport.playerId, "Anya")).toBeNull();
    await until(() => a.session.state?.name === "Anya");
    host.kick(b.session.transport.playerId);
    await until(() => b.session.ended === "kicked");
    expect(host.named).toHaveLength(1);
    expect(host.canStart(toyGame)).toBe(false);
  });
});

describe("a game", () => {
  it("never sends a player anyone else's hidden word", async () => {
    const host = await openHost();
    const players = await Promise.all(["Ana", "Ben", "Cam", "Dee"].map((n) => join(host, n)));
    host.start(toyGame, { rounds: 1 });
    await Promise.all(players.map((p) => stage(p, "play")));

    const words = players.map((_, i) => `hidden-word-${i}`);
    for (const i of [0, 1, 2]) players[i].session.act({ hide: words[i] });
    for (const i of [0, 1, 2]) await until(() => players[i].view().mine === words[i]);
    players.forEach((p, i) => {
      const got = JSON.stringify(p.incoming);
      words.forEach((w, j) => expect(got.includes(w), `player ${i} seeing word ${j}`).toBe(i === j && i !== 3));
    });

    players[3].session.act({ hide: words[3] });
    await until(() => players.every((p) => p.view().shown));
    expect(Object.values(players[0].view().words).sort()).toEqual(words);
  });

  it("splits into pods, and one pod hears nothing about another", async () => {
    const host = await openHost();
    const players = await Promise.all(Array.from({ length: 6 }, (_, i) => join(host, `Player ${i}`)));
    host.start(toyGame, {});
    await Promise.all(players.map((p) => stage(p, "play")));
    expect(host.game!.pods.map((p) => p.players.length)).toEqual([3, 3]);
    const inPod = (n: number) => players.filter((p) => p.session.state!.pod === n);
    for (const p of inPod(1)) p.session.act({ hide: "pod-one-word" });
    await until(() => inPod(1).every((p) => p.view().shown));
    expect(JSON.stringify(inPod(2).map((p) => p.incoming))).not.toContain("pod-one-word");
    expect(inPod(2).every((p) => !p.view().shown)).toBe(true);
  });

  it("brings a refreshed student back to the same seat mid-round", async () => {
    const host = await openHost();
    const [a, b] = await Promise.all([join(host, "Ana"), join(host, "Ben")]);
    host.start(toyGame, {});
    await stage(a, "play");
    a.session.act({ hide: "apple" });
    await until(() => a.view().mine === "apple");
    a.session.dispose();
    await until(() => !host.players.get(a.session.transport.playerId)!.online);
    const again = await connect(host.code, a.storage);
    await stage(again, "play");
    expect(again.session.state!.name).toBe("Ana");
    expect(again.view().mine).toBe("apple");
    b.session.act({ hide: "banana" });
    await until(() => again.view().shown);
  });

  it("seats late arrivals, and starts a new pod when the others are full", async () => {
    const host = await openHost();
    const first = await Promise.all(["Ana", "Ben", "Cam"].map((n) => join(host, n)));
    host.start(toyGame, {});
    await stage(first[0], "play");
    await stage(await join(host, "Dee"), "play");
    expect(host.game!.pods).toHaveLength(1);
    const e = await join(host, "Eli");
    await stage(e, "waiting");
    await stage(await join(host, "Flo"), "play");
    await stage(e, "play");
    expect(host.game!.pods.map((p) => p.players.length)).toEqual([4, 2]);
  });

  it("stops the clock and holds back moves while paused", async () => {
    const host = await openHost();
    const [a] = await Promise.all([join(host, "Ana"), join(host, "Ben")]);
    host.start(toyGame, {});
    await stage(a, "play");
    host.setPaused(true);
    await until(() => a.session.state?.paused);
    const at = host.clock();
    a.session.act({ hide: "early" });
    await new Promise((r) => setTimeout(r, 60));
    expect(host.clock()).toBe(at);
    expect(a.view().mine).toBeNull();
    host.setPaused(false);
    await until(() => !a.session.state?.paused);
    a.session.act({ hide: "later" });
    await until(() => a.view().mine === "later");
    expect(host.clock()).toBeGreaterThan(at);
  });

  it("ends with a podium, then plays again with the same class", async () => {
    const host = await openHost();
    const [a, b] = await Promise.all([join(host, "Ana"), join(host, "Ben")]);
    host.start(toyGame, { rounds: 1 });
    await stage(a, "play");
    a.session.act({ hide: "long-word" });
    b.session.act({ hide: "short" });
    await until(() => a.view().shown);
    expect(host.standings().map((s) => [s.name, s.score, s.place])).toEqual([
      ["Ana", 9, 1],
      ["Ben", 5, 2],
    ]);
    host.endGame();
    await stage(b, "end");
    expect(b.session.state!.result).toEqual({
      score: 5,
      podium: [
        { name: "Ana", score: 9 },
        { name: "Ben", score: 5 },
      ],
    });
    host.playAgain();
    await stage(b, "play");
    host.backToLobby();
    await stage(b, "lobby");
  });

  it("holds back what students write until the teacher approves it", async () => {
    const host = await openHost();
    const [a, b] = await Promise.all([join(host, "Ana"), join(host, "Ben")]);
    host.start(toyGame, {});
    await stage(a, "play");
    a.session.act({ say: "sh1t" });
    await until(() => a.session.note?.text === "Please choose different words.");
    a.session.act({ say: "hello class" });
    await until(() => host.held.length);
    expect(host.held).toMatchObject([{ name: "Ana", text: "hello class" }]);
    expect(b.session.note).toBeNull();
    host.moderate(host.held[0].id, true);
    await until(() => b.session.note?.text === "hello class");
    a.session.act({ say: "not this one" });
    await until(() => host.held.length);
    host.moderate(host.held[0].id, false);
    await until(() => a.session.note?.text.startsWith("Your teacher asked"));
    expect(JSON.stringify(b.incoming)).not.toContain("not this one");
  });
});

describe("the teacher's page refreshes", () => {
  it("picks the game up where it was", async () => {
    const storage = memoryStorage();
    const host = await openHost({ storage });
    const [a, b] = await Promise.all([join(host, "Ana"), join(host, "Ben")]);
    host.start(toyGame, {});
    await stage(a, "play");
    a.session.act({ hide: "apple" });
    await until(() => a.view().mine === "apple");
    host.save();
    host.dispose();
    await until(() => !a.session.hostOnline);

    const saved = readSnapshot(storage)!;
    const again = new HostSession({ transport: createHostTransport(wire(), saved), storage });
    cleanup.push(() => again.dispose());
    await again.open(saved, toyGame);
    await until(() => a.session.hostOnline);
    expect(again.named.map((p) => p.name)).toEqual(["Ana", "Ben"]);
    b.session.act({ hide: "banana" });
    await until(() => a.view().shown);
    expect(a.view().words[a.session.transport.playerId]).toBe("apple");

    again.closeRoom();
    await until(() => a.session.ended === "ended");
    expect(readSnapshot(storage)).toBeNull();
  });
});

describe("playThrough", () => {
  it("catches a game that leaks", () => {
    expect(playThrough(toyGame, { seed: 1, players: 4 }).steps).toBeGreaterThan(4);
    const leaky = { ...toyGame, viewForPlayer: (s: unknown) => s };
    expect(() => playThrough(leaky, { seed: 1, players: 4 })).toThrow(/secret/);
  });
});
