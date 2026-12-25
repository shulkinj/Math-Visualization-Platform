/**
 * A relay for several tabs of one browser, with no server (`?transport=local`). The host's tab runs the
 * same RelayRoom the servers run, and tabs talk over a BroadcastChannel.
 *
 * For trying games out only: every tab on a channel can see every message on it.
 */
import { randomId } from "../protocol";
import { RelayRoom, type Conn, type RoomRecord } from "../relayRoom";
import type { KeyValue, OpenWire } from "./types";

interface Packet {
  /** "hub", one tab's connection id, or "all" when the hub itself is closing. */
  to: string;
  /** Sender's connection id, on packets to the hub. */
  c?: string;
  k: "open" | "text" | "gone" | "down";
  x?: string;
}

const channelName = (code: string) => `mvp-relay-${code}`;
const recordKey = (code: string) => `mvp.localRoom.${code}`;

/** Runs a room in this tab. Returns a function that stops it. */
function startHub(code: string, storage: KeyValue): () => void {
  const channel = new BroadcastChannel(channelName(code));
  const post = (p: Packet) => channel.postMessage(p);
  const conns = new Map<string, Conn>();
  let timer: ReturnType<typeof setTimeout> | undefined;

  let record: RoomRecord | null = null;
  try {
    record = JSON.parse(storage.getItem(recordKey(code)) ?? "null") as RoomRecord | null;
  } catch {
    // start with an empty room
  }

  const room = new RelayRoom(
    {
      now: () => Date.now(),
      connections: () => conns.values(),
      save: (r) => (r ? storage.setItem(recordKey(code), JSON.stringify(r)) : storage.removeItem(recordKey(code))),
    },
    record,
  );

  const schedule = () => {
    clearTimeout(timer);
    const next = room.nextDeadline();
    if (next !== null) timer = setTimeout(() => (room.tick(), schedule()), Math.max(0, next - Date.now()));
  };

  channel.onmessage = (e: MessageEvent<Packet>) => {
    const p = e.data;
    const { c, x = "" } = p;
    if (p.to !== "hub" || !c) return;
    if (p.k === "open") {
      conns.set(c, {
        state: { since: Date.now() },
        send: (text) => post({ to: c, k: "text", x: text }),
        close: () => (conns.delete(c), post({ to: c, k: "down" })),
      });
      post({ to: c, k: "open" });
    } else {
      const conn = conns.get(c);
      if (!conn) return void (p.k === "text" && post({ to: c, k: "down" }));
      if (p.k === "text") room.onMessage(conn, x);
      else {
        conns.delete(c);
        room.onClose(conn);
      }
    }
    schedule();
  };
  schedule();

  return () => {
    clearTimeout(timer);
    post({ to: "all", k: "down" });
    channel.close();
  };
}

/** `storage` must outlive a refresh of the host's tab, so the room does too. */
export const sameBrowserWire =
  (storage: KeyValue): OpenWire =>
  (code, events, asHost) => {
    const stopHub = asHost ? startHub(code, storage) : null;
    const channel = new BroadcastChannel(channelName(code));
    const c = randomId(8);
    let done = false;

    const finish = () => {
      if (done) return false;
      done = true;
      clearTimeout(noAnswer);
      if (typeof removeEventListener === "function") removeEventListener("pagehide", close);
      channel.close();
      stopHub?.();
      return true;
    };
    const close = () => {
      if (!done) channel.postMessage({ to: "hub", c, k: "gone" } satisfies Packet);
      finish();
    };
    const down = () => {
      if (finish()) events.down();
    };
    const noAnswer = setTimeout(down, 1500);

    channel.onmessage = (e: MessageEvent<Packet>) => {
      const p = e.data;
      if (p.to !== c && p.to !== "all") return;
      if (p.k === "text") events.text(p.x ?? "");
      else if (p.k === "down") down();
      else {
        clearTimeout(noAnswer);
        events.open();
      }
    };
    if (typeof addEventListener === "function") addEventListener("pagehide", close);
    channel.postMessage({ to: "hub", c, k: "open" } satisfies Packet);

    return {
      send: (x) => {
        if (!done) channel.postMessage({ to: "hub", c, k: "text", x } satisfies Packet);
      },
      close,
    };
  };
