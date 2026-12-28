/** One student's side of the game. It only shows what the host sends and passes on what the student does. */
import type { ToHost, ToPlayer, PlayerState } from "./messages";
import type { ByeReason } from "./protocol";
import type { PlayerTransport } from "./transport";
import { applyPatch } from "./viewDelta";

export class PlayerSession {
  readonly transport: PlayerTransport;
  state: PlayerState | null = null;
  link: "online" | "reconnecting" = "online";
  hostOnline = true;
  ended: ByeReason | "lost" | null = null;
  /** The latest short message, with a number so the same words twice still count as new. */
  note: { n: number; text: string } | null = null;

  private clockAt = { clock: 0, received: 0 };
  /** The last view, to put changes on top of. */
  private lastView: { n: number; view: Record<string, unknown> } | null = null;
  private wanted: { name: string; pass?: string } | null = null;
  private version = 0;
  private readonly listeners = new Set<() => void>();
  private readonly now: () => number;

  constructor(transport: PlayerTransport, now: () => number = Date.now) {
    this.transport = transport;
    this.now = now;
    transport.onMessage((d) => this.onMessage(d as ToPlayer));
    transport.onPresence((e) => {
      if (e.type === "link") this.link = e.state;
      else if (e.type === "host") this.hostOnline = e.online;
      else if (e.type === "ended") this.ended = e.why;
      this.notify();
    });
  }

  connect = () => this.transport.connect();

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => void this.listeners.delete(fn);
  };
  getVersion = () => this.version;

  /** Ask to be called this. `pass` shows that it's a nickname the teacher approved. */
  submitName(name: string, pass?: string) {
    this.wanted = { name, ...(pass !== undefined && { pass }) };
    this.send({ k: "name", ...this.wanted });
  }

  act = (action: unknown) => this.send({ k: "act", a: action });

  /** Give up the seat. */
  leave() {
    this.transport.leave();
    this.transport.close();
    this.ended = "left";
    this.notify();
  }

  /** Go away but keep the seat, e.g. when the page closes. */
  dispose() {
    this.transport.close();
  }

  /** Time left in this phase, or null if it has no limit. */
  remainingMs(): number | null {
    const { phase, paused } = this.state ?? {};
    if (!phase || phase.endsAt === null) return null;
    const since = paused ? 0 : this.now() - this.clockAt.received;
    return Math.max(0, phase.endsAt - this.clockAt.clock - since);
  }

  private send(m: ToHost) {
    this.transport.send(m);
  }

  private onMessage(m: ToPlayer) {
    if (m.k === "note") {
      this.note = { n: (this.note?.n ?? 0) + 1, text: m.text };
    } else if (m.k === "state") {
      const hadName = this.state?.name;
      const state = this.whole(m.s);
      if (!state) return this.send({ k: "again" });
      this.state = state;
      this.clockAt = { clock: m.clock, received: this.now() };
      // If our old seat was given away while we were offline, sit back down under the same name.
      if (hadName && !m.s.name && this.wanted) this.send({ k: "name", ...this.wanted });
    }
    this.notify();
  }

  /** Put the changes in a message into the last view. Null if that isn't the view they belong to. */
  private whole({ viewN, changes, ...s }: PlayerState): PlayerState | null {
    if (viewN === undefined) return s;
    if (changes) {
      if (this.lastView?.n !== viewN - 1) return null;
      s.view = applyPatch(this.lastView.view, changes);
    }
    this.lastView = { n: viewN, view: s.view as Record<string, unknown> };
    return s;
  }

  private notify() {
    this.version++;
    for (const fn of [...this.listeners]) fn();
  }
}
