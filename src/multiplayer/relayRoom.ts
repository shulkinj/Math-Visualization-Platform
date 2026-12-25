/**
 * One room of the relay: who is connected, who may speak as whom, and nothing about the game.
 *
 * This is the whole relay. The Node server, the Cloudflare Worker and the same-browser hub are thin shells
 * that own sockets, storage and timers, so all three behave the same. No I/O and no clock of its own.
 */
import {
  ERRORS,
  FATAL,
  LIMITS,
  parseClientFrame,
  randomId,
  TokenBucket,
  type ByeReason,
  type ClientFrame,
  type ErrorCode,
  type RelayFrame,
} from "./protocol";
import { sha256 } from "./sha256";

/** What the relay remembers about one connection. Small, so the Worker can keep it on a sleeping socket. */
export interface ConnState {
  since: number;
  role?: "host" | "player";
  id?: string;
}

export interface Conn {
  state: ConnState;
  send(text: string): void;
  close(code: number, reason: string): void;
}

/** Everything the relay stores about a room: hashes, seats and times. No names and no messages. */
export interface RoomRecord {
  keyHash: string;
  createdAt: number;
  /** When the teacher dropped off, or null while they are connected. */
  hostGoneAt: number | null;
  locked: boolean;
  /** Seats by player id. `off` is when that student dropped off. */
  players: Record<string, { tokenHash: string; off: number | null }>;
}

export interface RoomShell {
  now(): number;
  connections(): Iterable<Conn>;
  /** Keep the record so the room survives a restart; null deletes it. */
  save(record: RoomRecord | null): void;
  /** Addresses students can open, when the relay knows them (the school-network server does). */
  origins?: string[];
}

/** Marks a connection the room has let go of but whose socket hasn't closed yet. */
const GONE = Infinity;

export class RelayRoom {
  private record: RoomRecord | null;
  private readonly shell: RoomShell;
  private readonly buckets = new WeakMap<Conn, { bucket: TokenBucket; isHost: boolean; dropped: number }>();

  constructor(shell: RoomShell, record: RoomRecord | null = null) {
    this.shell = shell;
    this.record = record;
    if (record) this.reconcile(record);
  }

  get exists() {
    return this.record !== null;
  }

  /** After a restart the sockets may be gone without a close event, so match the record to who is really here. */
  private reconcile(record: RoomRecord) {
    const now = this.shell.now();
    if (!this.host()) record.hostGoneAt ??= now;
    for (const [id, seat] of Object.entries(record.players)) if (!this.player(id)) seat.off ??= now;
  }

  // ---------- Events from the shell ----------

  onMessage(conn: Conn, text: string) {
    if (conn.state.since === GONE) return; // already told goodbye
    if (!this.allow(conn)) return;
    const parsed = parseClientFrame(text);
    if (!parsed.ok) return this.fail(conn, parsed.code);
    const f = parsed.frame;
    if (f.t === "ping") return this.send(conn, { t: "pong" });
    if (!conn.state.role) return this.hello(conn, f);
    if (conn.state.role === "host") return this.fromHost(conn, f);
    return this.fromPlayer(conn, f);
  }

  onClose(conn: Conn) {
    const { role, id } = conn.state;
    if (!this.record || !role) return;
    this.release(conn);
    if (role === "host") {
      this.record.hostGoneAt = this.shell.now();
      this.toPlayers({ t: "host", on: false });
    } else if (id && this.record.players[id]) {
      this.record.players[id].off = this.shell.now();
      this.toHost({ t: "player", id, s: "offline" });
    }
    this.save();
  }

  /** Call at `nextDeadline()`, or any time. */
  tick() {
    const now = this.shell.now();
    for (const c of [...this.shell.connections()])
      if (!c.state.role && now >= c.state.since + LIMITS.helloMs) c.close(4000, "no hello");
    const end = this.roomDeadline();
    if (end !== null && now >= end) this.end("expired");
  }

  /** The next time `tick` has something to do, or null. */
  nextDeadline(): number | null {
    const times: number[] = [];
    const end = this.roomDeadline();
    if (end !== null) times.push(end);
    for (const c of this.shell.connections()) if (!c.state.role) times.push(c.state.since + LIMITS.helloMs);
    const next = Math.min(...times);
    return next === Infinity ? null : next;
  }

  private roomDeadline(): number | null {
    if (!this.record) return null;
    const { createdAt, hostGoneAt } = this.record;
    const max = createdAt + LIMITS.roomMaxMs;
    return hostGoneAt === null ? max : Math.min(max, hostGoneAt + LIMITS.hostGraceMs);
  }

  // ---------- Who is connecting ----------

  private hello(conn: Conn, f: ClientFrame) {
    // An expired room can still be here if its timer is late.
    const end = this.roomDeadline();
    if (end !== null && this.shell.now() >= end) this.end("expired");

    const now = this.shell.now();
    const { origins } = this.shell;
    switch (f.t) {
      case "create": {
        if (this.record) return this.fail(conn, "taken");
        this.record = { keyHash: sha256(f.key), createdAt: now, hostGoneAt: null, locked: false, players: {} };
        conn.state = { ...conn.state, role: "host" };
        this.save();
        return this.send(conn, { t: "created", origins });
      }
      case "resume": {
        if (!this.record) return this.fail(conn, "no-room");
        if (sha256(f.key) !== this.record.keyHash) return this.fail(conn, "bad-key");
        const old = this.host();
        if (old) this.bye(old, "replaced");
        this.record.hostGoneAt = null;
        conn.state = { ...conn.state, role: "host" };
        this.save();
        const players = Object.entries(this.record.players).map(([id, p]): [string, boolean] => [id, p.off === null]);
        this.send(conn, { t: "resumed", players, locked: this.record.locked, origins });
        return this.toPlayers({ t: "host", on: true });
      }
      case "join": {
        if (!this.record) return this.fail(conn, "no-room");
        if (this.record.locked) return this.fail(conn, "locked");
        if (!this.makeSpace(this.record)) return this.fail(conn, "full");
        const id = randomId(8);
        const token = randomId(24);
        this.record.players[id] = { tokenHash: sha256(token), off: null };
        return this.seat(conn, id, token, "joined");
      }
      case "rejoin": {
        if (!this.record) return this.fail(conn, "no-room");
        const seat = Object.hasOwn(this.record.players, f.id) ? this.record.players[f.id] : undefined;
        if (!seat || seat.tokenHash !== sha256(f.token)) return this.fail(conn, "bad-token");
        const old = this.player(f.id);
        if (old) this.bye(old, "replaced");
        seat.off = null;
        return this.seat(conn, f.id, f.token, "online");
      }
      default:
        return this.fail(conn, "bad-frame");
    }
  }

  private seat(conn: Conn, id: string, token: string, s: "joined" | "online") {
    conn.state = { ...conn.state, role: "player", id };
    this.save();
    this.send(conn, { t: "welcome", id, token, host: this.record!.hostGoneAt === null });
    this.toHost({ t: "player", id, s });
  }

  /** True if there's a free seat, giving away the one that has been empty longest if need be. */
  private makeSpace(record: RoomRecord): boolean {
    const seats = Object.entries(record.players);
    if (seats.length < LIMITS.playersPerRoom) return true;
    const stale = seats
      .filter(([, p]) => p.off !== null && this.shell.now() - p.off >= LIMITS.staleSeatMs)
      .sort(([, a], [, b]) => a.off! - b.off!)[0];
    if (!stale) return false;
    delete record.players[stale[0]];
    this.toHost({ t: "player", id: stale[0], s: "left" });
    return true;
  }

  // ---------- Messages ----------

  private fromHost(conn: Conn, f: ClientFrame) {
    if (!this.record) return;
    switch (f.t) {
      case "to": {
        const c = this.player(f.to);
        if (c) this.send(c, { t: "msg", d: f.d });
        return;
      }
      case "kick": {
        if (!Object.hasOwn(this.record.players, f.id)) return;
        delete this.record.players[f.id];
        const c = this.player(f.id);
        if (c) this.bye(c, "kicked");
        this.save();
        return this.send(conn, { t: "player", id: f.id, s: "left" });
      }
      case "lock":
        this.record.locked = f.on;
        return this.save();
      case "end":
        return this.end("ended");
      default:
        return this.fail(conn, "bad-frame");
    }
  }

  private fromPlayer(conn: Conn, f: ClientFrame) {
    const id = conn.state.id!;
    if (!this.record) return;
    // The sender id comes from the connection, never from the message, so nobody can speak for someone else.
    if (f.t === "msg") return this.toHost({ t: "msg", from: id, d: f.d });
    if (f.t === "leave") {
      delete this.record.players[id];
      this.bye(conn, "left");
      this.save();
      return this.toHost({ t: "player", id, s: "left" });
    }
    return this.fail(conn, "bad-frame");
  }

  private end(why: ByeReason) {
    this.record = null;
    this.shell.save(null);
    for (const c of [...this.shell.connections()]) if (c.state.role) this.bye(c, why);
  }

  // ---------- Helpers ----------

  private allow(conn: Conn): boolean {
    const now = this.shell.now();
    const isHost = conn.state.role === "host";
    let b = this.buckets.get(conn);
    // The host's bigger allowance starts once it has proved it is the host.
    if (!b || b.isHost !== isHost) {
      b = { bucket: new TokenBucket(isHost ? LIMITS.hostRate : LIMITS.playerRate, now), isHost, dropped: 0 };
      this.buckets.set(conn, b);
    }
    if (b.bucket.take(now)) return true;
    b.dropped++;
    if (b.dropped === 1) this.fail(conn, "rate");
    if (b.dropped > LIMITS.maxDropped) conn.close(4008, "rate");
    return false;
  }

  private host(): Conn | undefined {
    for (const c of this.shell.connections()) if (c.state.role === "host") return c;
  }

  private player(id: string): Conn | undefined {
    for (const c of this.shell.connections()) if (c.state.role === "player" && c.state.id === id) return c;
  }

  private send(conn: Conn, frame: RelayFrame) {
    conn.send(JSON.stringify(frame));
  }

  private toHost(frame: RelayFrame) {
    const h = this.host();
    if (h) this.send(h, frame);
  }

  private toPlayers(frame: RelayFrame) {
    for (const c of this.shell.connections()) if (c.state.role === "player") this.send(c, frame);
  }

  private fail(conn: Conn, code: ErrorCode) {
    this.send(conn, { t: "err", code, message: ERRORS[code] });
    if (FATAL.has(code)) {
      this.release(conn);
      conn.close(4000, code);
    }
  }

  /** Say why, then hang up. The connection stops counting as anyone first, so its close event is ignored. */
  private bye(conn: Conn, why: ByeReason) {
    this.send(conn, { t: "bye", why });
    this.release(conn);
    conn.close(4001, why);
  }

  private release(conn: Conn) {
    conn.state = { since: GONE };
  }

  private save() {
    this.shell.save(this.record);
  }
}
