import {
  FATAL,
  generateRoomCode,
  PROTOCOL_VERSION,
  randomId,
  RelayError,
  secureRandom,
  type ClientFrame,
  type RelayFrame,
} from "../protocol";
import type { HostTransport, KeyValue, OpenWire, PlayerTransport, PresenceEvent, Transport, Wire } from "./types";

const v = PROTOCOL_VERSION;

const TIMING = {
  /** Say something this often, so school networks don't close an idle connection. */
  pingMs: 10_000,
  /** Silence this long means the connection is dead, even if the browser hasn't noticed. */
  silentMs: 25_000,
  /** The first attempt gives up after this. */
  firstTryMs: 8_000,
  /** Waits between reconnect attempts. */
  retryMs: [300, 1_000, 2_000, 4_000, 8_000],
};

/** Messages a player sends while offline are kept, up to this many, and sent on reconnecting. */
const MAX_QUEUED = 20;

/**
 * Keeps one connection to a room alive: hello, pings, and reconnecting with backoff.
 * The host and player transports add their own hello and commands.
 */
abstract class RelayClient implements Transport {
  private wire: Wire | null = null;
  private online = false;
  private finished = false;
  private attempts = 0;
  private lastHeard = 0;
  private pinger: ReturnType<typeof setInterval> | undefined;
  private retry: ReturnType<typeof setTimeout> | undefined;
  private first: { resolve(): void; reject(e: Error): void } | null = null;
  private readonly messageFns = new Set<(data: unknown, from: string) => void>();
  private readonly presenceFns = new Set<(e: PresenceEvent) => void>();

  protected queue: ClientFrame[] = [];
  protected readonly openWire: OpenWire;

  constructor(openWire: OpenWire) {
    this.openWire = openWire;
  }

  protected abstract readonly isHost: boolean;
  protected abstract roomCode(): string;
  protected abstract helloFrame(): ClientFrame;
  /** Handle a frame that isn't an ordinary message. True if it means we're in. */
  protected abstract onControl(f: RelayFrame): boolean;

  connect(): Promise<void> {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => this.failFirst(new RelayError("unreachable")), TIMING.firstTryMs);
      const clear = () => clearTimeout(timer);
      this.first = { resolve: () => (clear(), resolve()), reject: (e) => (clear(), reject(e)) };
      this.open();
    });
  }

  onMessage(fn: (data: unknown, from: string) => void) {
    this.messageFns.add(fn);
    return () => void this.messageFns.delete(fn);
  }

  onPresence(fn: (e: PresenceEvent) => void) {
    this.presenceFns.add(fn);
    return () => void this.presenceFns.delete(fn);
  }

  abstract send(data: unknown, to?: string): void;

  close() {
    this.finished = true;
    this.online = false;
    clearInterval(this.pinger);
    clearTimeout(this.retry);
    const wire = this.wire;
    this.wire = null;
    wire?.close();
  }

  protected frame(f: ClientFrame, keepWhileOffline = false) {
    if (this.online) this.wire?.send(JSON.stringify(f));
    else if (keepWhileOffline && !this.finished) this.queue = [...this.queue, f].slice(-MAX_QUEUED);
  }

  protected emit(e: PresenceEvent) {
    for (const fn of [...this.presenceFns]) fn(e);
  }

  /** Try the first connection again with a different hello (a new code, or a fresh seat). */
  protected restart() {
    this.dropWire();
    this.open();
  }

  private open() {
    if (this.finished) return;
    this.lastHeard = Date.now();
    let current = true;
    const mine = (run: () => void) => () => {
      if (current && !this.finished) run();
    };
    const wire = this.openWire(
      this.roomCode(),
      {
        open: mine(() => this.wire?.send(JSON.stringify(this.helloFrame()))),
        text: (text) => mine(() => this.onText(text))(),
        down: mine(() => ((current = false), this.onDown())),
      },
      this.isHost,
    );
    this.wire = {
      send: (t) => wire.send(t),
      close: () => {
        current = false;
        wire.close();
      },
    };
    clearInterval(this.pinger);
    this.pinger = setInterval(() => {
      if (Date.now() - this.lastHeard > TIMING.silentMs) {
        this.dropWire();
        this.onDown();
      } else if (this.online) this.frame({ t: "ping" });
    }, TIMING.pingMs);
  }

  private dropWire() {
    const wire = this.wire;
    this.wire = null;
    this.online = false;
    wire?.close();
  }

  private onText(text: string) {
    this.lastHeard = Date.now();
    let f: RelayFrame;
    try {
      f = JSON.parse(text) as RelayFrame;
    } catch {
      return;
    }
    switch (f.t) {
      case "pong":
        return;
      case "msg":
        for (const fn of [...this.messageFns]) fn(f.d, f.from ?? "");
        return;
      case "bye":
        this.close();
        return this.emit({ type: "ended", why: f.why });
      case "err":
        if (!FATAL.has(f.code)) return void console.warn(`[relay] ${f.message}`);
        if (this.recover(f.code)) return;
        if (this.first) return this.failFirst(new RelayError(f.code, f.message));
        this.close();
        return this.emit({ type: "ended", why: f.code === "no-room" ? "expired" : "lost" });
      default:
        if (!this.onControl(f)) return;
        this.online = true;
        this.attempts = 0;
        for (const q of this.queue.splice(0)) this.frame(q);
        if (this.first) {
          this.first.resolve();
          this.first = null;
        } else this.emit({ type: "link", state: "online" });
    }
  }

  /** A chance to get past a fatal error. True if a new attempt has started. */
  protected recover(_code: string): boolean {
    return false;
  }

  protected get isFirst() {
    return this.first !== null;
  }

  private failFirst(e: Error) {
    const first = this.first;
    this.first = null;
    this.close();
    first?.reject(e);
  }

  private onDown() {
    this.wire = null;
    const wasOnline = this.online;
    this.online = false;
    if (this.first) return this.failFirst(new RelayError("unreachable"));
    if (wasOnline) this.emit({ type: "link", state: "reconnecting" });
    const wait = TIMING.retryMs[Math.min(this.attempts++, TIMING.retryMs.length - 1)];
    clearTimeout(this.retry);
    // A little randomness, so a whole class doesn't reconnect in the same instant.
    this.retry = setTimeout(() => this.open(), wait * (0.7 + Math.random() * 0.6));
  }
}

class HostClient extends RelayClient implements HostTransport {
  protected readonly isHost = true;
  readonly key: string;
  code: string;
  origins: string[] | null = null;
  locked = false;
  seats = new Map<string, boolean>();
  private created: boolean;
  private codeTries = 0;

  constructor(openWire: OpenWire, saved?: { code: string; key: string }) {
    super(openWire);
    this.created = saved !== undefined;
    this.code = saved?.code ?? generateRoomCode(secureRandom);
    this.key = saved?.key ?? randomId(32);
  }

  protected roomCode() {
    return this.code;
  }

  protected helloFrame(): ClientFrame {
    return { v, t: this.created ? "resume" : "create", key: this.key };
  }

  protected onControl(f: RelayFrame) {
    if (f.t === "created" || f.t === "resumed") {
      const again = !this.isFirst;
      this.created = true;
      this.origins = f.origins ?? null;
      if (f.t === "resumed") {
        this.locked = f.locked;
        const before = this.seats;
        this.seats = new Map(f.players);
        // After a dropped connection, catch up on who came and went meanwhile.
        if (again) {
          for (const id of before.keys()) if (!this.seats.has(id)) this.emit({ type: "player", id, status: "left" });
          for (const [id, on] of this.seats) this.emit({ type: "player", id, status: on ? "online" : "offline" });
        }
      }
      return true;
    }
    if (f.t === "player") {
      if (f.s === "left") this.seats.delete(f.id);
      else this.seats.set(f.id, f.s !== "offline");
      this.emit({ type: "player", id: f.id, status: f.s });
    }
    return false;
  }

  protected recover(code: string) {
    if (code !== "taken" || !this.isFirst || ++this.codeTries > 20) return false;
    this.code = generateRoomCode(secureRandom);
    this.restart();
    return true;
  }

  send(data: unknown, to?: string) {
    if (to) this.frame({ t: "to", to, d: data });
  }
  kick(id: string) {
    this.frame({ t: "kick", id }, true);
  }
  setLocked(on: boolean) {
    this.locked = on;
    this.frame({ t: "lock", on }, true);
  }
  endRoom() {
    this.frame({ t: "end" });
  }
}

interface Seat {
  id: string;
  token: string;
}

class PlayerClient extends RelayClient implements PlayerTransport {
  protected readonly isHost = false;
  readonly code: string;
  private seat: Seat | null;
  private readonly storage: KeyValue | null;

  constructor(openWire: OpenWire, code: string, storage: KeyValue | null) {
    super(openWire);
    this.code = code;
    this.storage = storage;
    this.seat = readSeat(storage, code);
  }

  get playerId() {
    return this.seat?.id ?? "";
  }

  protected roomCode() {
    return this.code;
  }

  protected helloFrame(): ClientFrame {
    return this.seat ? { v, t: "rejoin", ...this.seat } : { v, t: "join" };
  }

  protected onControl(f: RelayFrame) {
    if (f.t === "welcome") {
      this.seat = { id: f.id, token: f.token };
      write(this.storage, seatKey(this.code), JSON.stringify(this.seat));
      this.emit({ type: "host", online: f.host });
      return true;
    }
    if (f.t === "host") this.emit({ type: "host", online: f.on });
    return false;
  }

  /** Our old seat is gone, so sit down again as someone new. */
  protected recover(code: string) {
    if (code === "no-room") this.forgetSeat();
    if (code !== "bad-token" || !this.seat) return false;
    this.forgetSeat();
    this.restart();
    return true;
  }

  protected emit(e: PresenceEvent) {
    // "Replaced" means another tab took over this seat, so the seat is still good.
    if (e.type === "ended" && e.why !== "replaced") this.forgetSeat();
    super.emit(e);
  }

  send(data: unknown) {
    this.frame({ t: "msg", d: data }, true);
  }

  leave() {
    this.frame({ t: "leave" });
    this.forgetSeat();
  }

  private forgetSeat() {
    this.seat = null;
    write(this.storage, seatKey(this.code), null);
  }
}

const seatKey = (code: string) => `mvp.seat.${code}`;

function readSeat(storage: KeyValue | null, code: string): Seat | null {
  try {
    const s = JSON.parse(storage?.getItem(seatKey(code)) ?? "null") as Partial<Seat> | null;
    return s && typeof s.id === "string" && typeof s.token === "string" ? { id: s.id, token: s.token } : null;
  } catch {
    return null; // storage blocked or corrupted: just join again
  }
}

function write(storage: KeyValue | null, key: string, value: string | null) {
  try {
    if (value === null) storage?.removeItem(key);
    else storage?.setItem(key, value);
  } catch {
    // Storage can be blocked. The game still works, but a refresh loses the seat.
  }
}

/** Host a new room, or go back to `saved`. */
export const createHostTransport = (openWire: OpenWire, saved?: { code: string; key: string }): HostTransport =>
  new HostClient(openWire, saved);

/** Join a room. The seat is remembered in `storage`, so a refresh comes back as the same player. */
export const createPlayerTransport = (openWire: OpenWire, code: string, storage: KeyValue | null): PlayerTransport =>
  new PlayerClient(openWire, code, storage);
