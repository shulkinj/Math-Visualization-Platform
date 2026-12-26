/**
 * The messages between browsers and the relay, shared by both sides.
 *
 * The relay reads only the envelope (`t`, `to`, ...). What games and the lobby say to each other travels
 * in `d`, which the relay forwards without looking inside. Every connection opens with one hello frame that
 * carries the protocol version and says who is connecting; secrets go in that frame, never in a URL.
 */

export const PROTOCOL_VERSION = 1;

export const LIMITS = {
  /** Biggest message either way, in UTF-8 bytes. */
  messageBytes: 8 * 1024,
  /** Messages per second a student may send, and how many may arrive in one burst. */
  playerRate: { perSecond: 20, burst: 40 },
  /** The one host sends a separate view to every player, so it needs about ten times as much. */
  hostRate: { perSecond: 200, burst: 400 },
  /** Dropped messages before the relay hangs up. */
  maxDropped: 100,
  playersPerRoom: 40,
  /** How long a room waits for the teacher to come back. */
  hostGraceMs: 10 * 60_000,
  /** Rooms are deleted after this, whatever is happening. */
  roomMaxMs: 4 * 60 * 60_000,
  /** A connection that hasn't said hello by now is closed. */
  helloMs: 10_000,
  /** In a full room, a seat whose student has been gone this long goes to the next one who joins. */
  staleSeatMs: 60_000,
} as const;

export const NAME_LENGTH = { min: 2, max: 16 } as const;

// ---------- Room codes ----------

/** No vowels (and no Y or L), so a code can't spell a word or be misread. */
export const ROOM_ALPHABET = "BCDFGHJKMNPQRSTVWXZ";
export const ROOM_CODE_LENGTH = 4;

/** A random unused code. `random` returns numbers in [0, 1). */
export function generateRoomCode(random: () => number, isTaken: (code: string) => boolean = () => false): string {
  for (let tries = 0; tries < 10_000; tries++) {
    let code = "";
    for (let i = 0; i < ROOM_CODE_LENGTH; i++) code += ROOM_ALPHABET[Math.floor(random() * ROOM_ALPHABET.length)];
    if (!isTaken(code)) return code;
  }
  throw new Error("No free room codes");
}

/** What a student typed, as a room code: " bc-df " gives "BCDF". Null if it can't be one. */
export function normalizeRoomCode(input: string): string | null {
  const code = input.toUpperCase().replace(/[\s-]/g, "");
  return code.length === ROOM_CODE_LENGTH && [...code].every((c) => ROOM_ALPHABET.includes(c)) ? code : null;
}

// ---------- Frames ----------

export type HelloFrame =
  | { v: number; t: "create"; key: string }
  | { v: number; t: "resume"; key: string }
  | { v: number; t: "join" }
  | { v: number; t: "rejoin"; id: string; token: string };

export type ClientFrame =
  | HelloFrame
  | { t: "to"; to: string; d: unknown }
  | { t: "kick"; id: string }
  | { t: "lock"; on: boolean }
  | { t: "end" }
  | { t: "msg"; d: unknown }
  | { t: "leave" }
  | { t: "ping" };

export type PlayerStatus = "joined" | "online" | "offline" | "left";

/** Why a connection is over for good. */
export type ByeReason = "kicked" | "ended" | "expired" | "replaced" | "left";

export type RelayFrame =
  | { t: "created"; origins?: string[] }
  | { t: "resumed"; players: [id: string, online: boolean][]; locked: boolean; origins?: string[] }
  | { t: "welcome"; id: string; token: string; host: boolean }
  | { t: "player"; id: string; s: PlayerStatus }
  | { t: "host"; on: boolean }
  | { t: "msg"; from?: string; d: unknown }
  | { t: "bye"; why: ByeReason }
  | { t: "err"; code: ErrorCode; message: string }
  | { t: "pong" };

export const ERRORS = {
  version: "This page is out of date. Reload it and try again.",
  "no-room": "There's no game with that code. Check the code on the board.",
  taken: "That room code is already in use.",
  locked: "Your teacher has locked this room. Ask them to unlock it.",
  full: "This room is full.",
  "bad-key": "Only the teacher who opened this room can host it.",
  "bad-token": "Your seat has expired. Join again with the code.",
  "bad-frame": "The relay didn't understand that message.",
  "too-big": "That message is too big.",
  rate: "Too many messages at once. Slow down a little.",
  unreachable: "Can't reach the game server.",
} as const;

export type ErrorCode = keyof typeof ERRORS;

/** These end the connection. The others only drop one message. */
export const FATAL: ReadonlySet<ErrorCode> = new Set([
  "version",
  "no-room",
  "taken",
  "locked",
  "full",
  "bad-key",
  "bad-token",
  "unreachable",
]);

export class RelayError extends Error {
  readonly code: ErrorCode;
  constructor(code: ErrorCode, message: string = ERRORS[code]) {
    super(message);
    this.code = code;
  }
}

// ---------- Reading untrusted frames ----------

const encoder = new TextEncoder();
/** Size on the wire. Skips the exact count when even three bytes a character would fit. */
export const byteLength = (text: string) => encoder.encode(text).length;
export const isTooBig = (text: string) =>
  text.length > LIMITS.messageBytes ||
  (text.length * 3 > LIMITS.messageBytes && byteLength(text) > LIMITS.messageBytes);

export type ParsedFrame = { ok: true; frame: ClientFrame } | { ok: false; code: ErrorCode };

const isId = (x: unknown): x is string => typeof x === "string" && x.length > 0 && x.length <= 64;

/** Check a frame from a browser. Unknown fields are dropped, so nobody can smuggle in a sender id. */
export function parseClientFrame(text: string): ParsedFrame {
  if (isTooBig(text)) return { ok: false, code: "too-big" };
  const bad: ParsedFrame = { ok: false, code: "bad-frame" };
  const good = (frame: ClientFrame): ParsedFrame => ({ ok: true, frame });
  let f: Record<string, unknown>;
  try {
    const parsed = JSON.parse(text) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return bad;
    f = parsed as Record<string, unknown>;
  } catch {
    return bad;
  }
  const v = PROTOCOL_VERSION;
  switch (f.t) {
    case "create":
    case "resume":
      if (f.v !== v) return { ok: false, code: "version" };
      return isId(f.key) && f.key.length >= 20 ? good({ v, t: f.t, key: f.key }) : bad;
    case "join":
      return f.v === v ? good({ v, t: "join" }) : { ok: false, code: "version" };
    case "rejoin":
      if (f.v !== v) return { ok: false, code: "version" };
      return isId(f.id) && isId(f.token) ? good({ v, t: "rejoin", id: f.id, token: f.token }) : bad;
    case "to":
      return isId(f.to) && "d" in f ? good({ t: "to", to: f.to, d: f.d }) : bad;
    case "kick":
      return isId(f.id) ? good({ t: "kick", id: f.id }) : bad;
    case "lock":
      return typeof f.on === "boolean" ? good({ t: "lock", on: f.on }) : bad;
    case "msg":
      return "d" in f ? good({ t: "msg", d: f.d }) : bad;
    case "end":
    case "leave":
    case "ping":
      return good({ t: f.t });
    default:
      return bad;
  }
}

// ---------- Rate limit ----------

/** Allows `perSecond` on average, with bursts up to `burst`. */
export class TokenBucket {
  private tokens: number;
  private last: number;
  private readonly rate: { perSecond: number; burst: number };
  constructor(rate: { perSecond: number; burst: number }, now: number) {
    this.rate = rate;
    this.tokens = rate.burst;
    this.last = now;
  }
  take(now: number): boolean {
    this.tokens = Math.min(this.rate.burst, this.tokens + (Math.max(0, now - this.last) / 1000) * this.rate.perSecond);
    this.last = now;
    if (this.tokens < 1) return false;
    this.tokens--;
    return true;
  }
}

// ---------- Secrets ----------

const ID_ALPHABET = "abcdefghijkmnpqrstuvwxyz23456789"; // 32 characters, so each random byte maps evenly

/** An unguessable id. Uses getRandomValues, which also works on a plain http:// page on the school network. */
export function randomId(length: number): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(length)), (b) => ID_ALPHABET[b % 32]).join("");
}

export const secureRandom = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;

/** What the school-network server says at `/relay/addresses`. */
export interface JoinAddresses {
  /** Where students on this network can open the site, the likeliest first. */
  origins: string[];
  /** False if there's no built site to open there. */
  built: boolean;
}
