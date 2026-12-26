import type { ByeReason, PlayerStatus } from "../protocol";

/** What a transport reports about connections, as opposed to messages. */
export type PresenceEvent =
  /** Our own link to the relay. While reconnecting, the transport keeps trying by itself. */
  | { type: "link"; state: "online" | "reconnecting" }
  /** Host only: a student arrived, dropped off, came back or left for good. */
  | { type: "player"; id: string; status: PlayerStatus }
  /** Players only: is the teacher there? */
  | { type: "host"; online: boolean }
  /** The connection is over and won't come back. */
  | { type: "ended"; why: ByeReason | "lost" };

/** How the two ends of a game talk. Games and screens never learn which kind is in use. */
export interface Transport {
  /** Rejects with a RelayError if the first attempt fails. Later drops are repaired automatically. */
  connect(): Promise<void>;
  /** Players send to the host. The host says which player. */
  send(data: unknown, to?: string): void;
  onMessage(fn: (data: unknown, from: string) => void): () => void;
  onPresence(fn: (e: PresenceEvent) => void): () => void;
  close(): void;
}

export interface HostTransport extends Transport {
  readonly code: string;
  readonly key: string;
  /** Addresses students can open, if the relay knows better than the address bar (school-network server). */
  readonly origins: string[] | null;
  /** Who was in the room when we connected. Empty for a new room. */
  readonly seats: ReadonlyMap<string, boolean>;
  readonly locked: boolean;
  kick(playerId: string): void;
  setLocked(on: boolean): void;
  endRoom(): void;
}

export interface PlayerTransport extends Transport {
  readonly code: string;
  /** Our id, once connected. */
  readonly playerId: string;
  /** Give up our seat. `close` keeps it, so we can come back. */
  leave(): void;
}

/** One raw text connection to a room on some relay. */
export interface Wire {
  send(text: string): void;
  close(): void;
}

export interface WireEvents {
  open(): void;
  text(text: string): void;
  /** The connection failed or dropped. Called at most once. */
  down(): void;
}

/** Opens a wire to a room. `asHost` matters only to the same-browser relay, which runs in the host's tab. */
export type OpenWire = (code: string, events: WireEvents, asHost: boolean) => Wire;

/** The parts of Storage we use, so tests can pass their own. */
export type KeyValue = Pick<Storage, "getItem" | "setItem" | "removeItem">;
