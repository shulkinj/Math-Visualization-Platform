import { beforeEach, describe, expect, it } from "vitest";
import { LIMITS, PROTOCOL_VERSION, type RelayFrame } from "./protocol";
import { RelayRoom, type Conn, type RoomRecord } from "./relayRoom";

const v = PROTOCOL_VERSION;
const KEY = "k".repeat(32);

let now = 0;
let conns: Set<FakeConn>;
let saved: RoomRecord | null;
let room: RelayRoom;

class FakeConn implements Conn {
  state = { since: now } as Conn["state"];
  got: RelayFrame[] = [];
  closed: string | null = null;
  send(text: string) {
    this.got.push(JSON.parse(text) as RelayFrame);
  }
  close(_code: number, reason: string) {
    if (this.closed !== null) return;
    this.closed = reason;
    conns.delete(this);
    room.onClose(this);
  }
  /** Send a frame, and return what came back to this connection. */
  say(frame: object): RelayFrame[] {
    const before = this.got.length;
    room.onMessage(this, JSON.stringify(frame));
    return this.got.slice(before);
  }
  drop() {
    this.close(1006, "network");
  }
}

const newRoom = (record: RoomRecord | null = null) =>
  new RelayRoom({ now: () => now, connections: () => conns, save: (r) => (saved = r && structuredClone(r)) }, record);

function open(hello?: object): FakeConn {
  const c = new FakeConn();
  conns.add(c);
  if (hello) c.say(hello);
  return c;
}

const host = () => open({ v, t: "create", key: KEY });
function join() {
  const conn = open({ v, t: "join" });
  const w = conn.got[0];
  if (w?.t !== "welcome") throw new Error(`Not welcome: ${JSON.stringify(w)}`);
  return { conn, id: w.id, token: w.token };
}

beforeEach(() => {
  now = 1_000_000;
  conns = new Set();
  saved = null;
  room = newRoom();
});

describe("joining", () => {
  it("lets one host create a room and students join it", () => {
    const h = host();
    expect(h.got).toEqual([{ t: "created" }]);
    const p = join();
    expect(h.got.at(-1)).toEqual({ t: "player", id: p.id, s: "joined" });
  });

  it("refuses a second room with the same code, and joining a room that isn't there", () => {
    expect(open({ v, t: "join" }).got[0]).toMatchObject({ t: "err", code: "no-room" });
    host();
    const second = open({ v, t: "create", key: "z".repeat(32) });
    expect(second.got[0]).toMatchObject({ t: "err", code: "taken" });
    expect(second.closed).toBe("taken");
  });

  it("explains a version mismatch and hangs up", () => {
    const c = open({ v: 99, t: "join" });
    expect(c.got[0]).toMatchObject({ code: "version", message: expect.stringContaining("Reload") });
    expect(c.closed).toBe("version");
  });

  it("holds at most 40, and gives away a seat only when its student is long gone", () => {
    host();
    const players = Array.from({ length: LIMITS.playersPerRoom }, join);
    expect(open({ v, t: "join" }).got[0]).toMatchObject({ code: "full" });
    players[3].conn.drop();
    expect(open({ v, t: "join" }).got[0]).toMatchObject({ code: "full" });
    now += LIMITS.staleSeatMs;
    join();
    expect(open({ v, t: "rejoin", id: players[3].id, token: players[3].token }).got[0]).toMatchObject({
      code: "bad-token",
    });
  });

  it("a locked room refuses new students but lets current ones back in", () => {
    const h = host();
    const p = join();
    h.say({ t: "lock", on: true });
    expect(open({ v, t: "join" }).got[0]).toMatchObject({ code: "locked" });
    p.conn.drop();
    expect(open({ v, t: "rejoin", id: p.id, token: p.token }).got[0]).toMatchObject({ t: "welcome", id: p.id });
    h.say({ t: "lock", on: false });
    join();
  });

  it("closes a connection that never says hello", () => {
    const c = open();
    expect(room.nextDeadline()).toBe(now + LIMITS.helloMs);
    now += LIMITS.helloMs;
    room.tick();
    expect(c.closed).toBe("no hello");
  });
});

describe("messages", () => {
  it("stamps the sender, whatever the message claims", () => {
    const h = host();
    const a = join();
    const b = join();
    a.conn.say({ t: "msg", from: b.id, id: b.id, d: { hi: 1 } });
    expect(h.got.at(-1)).toEqual({ t: "msg", from: a.id, d: { hi: 1 } });
  });

  it("sends the host's messages to one player only", () => {
    const h = host();
    const a = join();
    const b = join();
    const before = b.conn.got.length;
    h.say({ t: "to", to: a.id, d: "secret" });
    expect(a.conn.got.at(-1)).toEqual({ t: "msg", d: "secret" });
    expect(b.conn.got.length).toBe(before);
  });

  it("students can't use host commands, or reach each other", () => {
    host();
    const a = join();
    const b = join();
    const before = b.conn.got.length;
    for (const f of [{ t: "to", to: b.id, d: 1 }, { t: "kick", id: b.id }, { t: "lock", on: true }, { t: "end" }])
      expect(a.conn.say(f)).toEqual([expect.objectContaining({ code: "bad-frame" })]);
    expect(b.conn.got.length).toBe(before);
    expect(room.exists).toBe(true);
  });

  it("slows down a flood, then hangs up", () => {
    const h = host();
    const p = join();
    const before = h.got.length;
    for (let i = 0; i < 60; i++) p.conn.say({ t: "msg", d: i });
    expect(h.got.length - before).toBe(LIMITS.playerRate.burst - 1); // the hello used one
    expect(p.conn.got.filter((f) => f.t === "err")).toHaveLength(1);
    for (let i = 0; i < 100; i++) p.conn.say({ t: "msg", d: i });
    expect(p.conn.closed).toBe("rate");
  });

  it("lets the host send a view to every player at once", () => {
    const h = host();
    const p = join();
    for (let i = 0; i < 300; i++) h.say({ t: "to", to: p.id, d: i });
    expect(p.conn.got.filter((f) => f.t === "msg")).toHaveLength(300);
  });

  it("refuses an oversized message but keeps the connection", () => {
    const h = host();
    const p = join();
    const before = h.got.length;
    expect(p.conn.say({ t: "msg", d: "x".repeat(9000) })).toEqual([expect.objectContaining({ code: "too-big" })]);
    expect(h.got.length).toBe(before);
    expect(p.conn.closed).toBeNull();
  });
});

describe("coming back", () => {
  it("a student gets the same seat with their token", () => {
    const h = host();
    const p = join();
    p.conn.drop();
    expect(h.got.at(-1)).toEqual({ t: "player", id: p.id, s: "offline" });
    const back = open({ v, t: "rejoin", id: p.id, token: p.token });
    expect(back.got[0]).toMatchObject({ t: "welcome", id: p.id });
    expect(h.got.at(-1)).toEqual({ t: "player", id: p.id, s: "online" });
  });

  it("nobody can take a seat without its token", () => {
    host();
    const p = join();
    expect(open({ v, t: "rejoin", id: p.id, token: "guess" }).got[0]).toMatchObject({ code: "bad-token" });
    expect(open({ v, t: "rejoin", id: "__proto__", token: "guess" }).got[0]).toMatchObject({ code: "bad-token" });
    expect(p.conn.closed).toBeNull();
  });

  it("keeps one connection per student: the newest", () => {
    const h = host();
    const p = join();
    const second = open({ v, t: "rejoin", id: p.id, token: p.token });
    expect(p.conn.got.at(-1)).toEqual({ t: "bye", why: "replaced" });
    expect(second.closed).toBeNull();
    // The old socket closing must not mark the student as gone.
    expect(h.got.at(-1)).toEqual({ t: "player", id: p.id, s: "online" });
  });

  it("the teacher can resume with the key, and only with the key", () => {
    const h = host();
    const p = join();
    h.drop();
    expect(p.conn.got.at(-1)).toEqual({ t: "host", on: false });
    expect(open({ v, t: "resume", key: "x".repeat(32) }).got[0]).toMatchObject({ code: "bad-key" });
    expect(open({ v, t: "resume", key: KEY }).got[0]).toEqual({ t: "resumed", players: [[p.id, true]], locked: false });
    expect(p.conn.got.at(-1)).toEqual({ t: "host", on: true });
  });

  it("a kicked student is out, and their token is dead", () => {
    const h = host();
    const p = join();
    h.say({ t: "kick", id: p.id });
    expect(p.conn.got.at(-1)).toEqual({ t: "bye", why: "kicked" });
    expect(h.got.at(-1)).toEqual({ t: "player", id: p.id, s: "left" });
    expect(open({ v, t: "rejoin", id: p.id, token: p.token }).got[0]).toMatchObject({ code: "bad-token" });
  });
});

describe("the end of a room", () => {
  it("waits 10 minutes for the teacher, then closes", () => {
    const h = host();
    const p = join();
    h.drop();
    now += LIMITS.hostGraceMs - 1;
    room.tick();
    expect(room.exists).toBe(true);
    now += 1;
    expect(room.nextDeadline()).toBe(now);
    room.tick();
    expect(room.exists).toBe(false);
    expect(p.conn.got.at(-1)).toEqual({ t: "bye", why: "expired" });
    expect(open({ v, t: "resume", key: KEY }).got[0]).toMatchObject({ code: "no-room" });
  });

  it("forgets an expired room even if the timer never fired", () => {
    host().drop();
    now += LIMITS.hostGraceMs;
    expect(open({ v, t: "join" }).got[0]).toMatchObject({ code: "no-room" });
  });

  it("deletes a room after 4 hours even with the teacher there", () => {
    const h = host();
    now += LIMITS.roomMaxMs;
    room.tick();
    expect(h.got.at(-1)).toEqual({ t: "bye", why: "expired" });
    expect(saved).toBeNull();
  });

  it("the teacher can end it for everyone", () => {
    const h = host();
    const p = join();
    h.say({ t: "end" });
    expect(p.conn.got.at(-1)).toEqual({ t: "bye", why: "ended" });
    expect(room.exists).toBe(false);
  });
});

describe("what the relay stores", () => {
  it("is only hashes, seats and times: no keys, tokens or messages", () => {
    const h = host();
    const p = join();
    p.conn.say({ t: "msg", d: "top secret" });
    h.say({ t: "to", to: p.id, d: "top secret" });
    const text = JSON.stringify(saved);
    for (const secret of [KEY, p.token, "top secret"]) expect(text).not.toContain(secret);
  });

  it("is enough to pick the room up again after the relay restarts", () => {
    host();
    const p = join();
    const record = structuredClone(saved);
    conns.clear();
    room = newRoom(record);
    expect(room.nextDeadline()).toBe(now + LIMITS.hostGraceMs);
    expect(open({ v, t: "rejoin", id: p.id, token: p.token }).got[0]).toMatchObject({ t: "welcome", host: false });
    expect(open({ v, t: "resume", key: KEY }).got[0]).toMatchObject({ t: "resumed", players: [[p.id, true]] });
  });
});
