import type { Deed, DeedsSaved } from "../../core/classApi";
import type { Reply } from "../api";

/** Something a student did, waiting in this browser until the server has it. */
export interface Waiting extends Omit<Deed, "ago"> {
  set: string;
  /** What the page told the student, to compare with the server's answer. */
  said: boolean | null;
  at: number;
}
export interface OutboxState {
  waiting: number;
  /** Sending has failed at least once since the last success. */
  stuck: boolean;
  /** They were signed out. Signing in again sends the rest. */
  signedOut: boolean;
  /** Answers given after the homework closed, which weren't taken. */
  tooLate: number;
}
interface Parts {
  storage: Pick<Storage, "getItem" | "setItem" | "removeItem">;
  send: (set: string, deeds: Deed[]) => Promise<Reply<DeedsSaved>>;
  /** Whether this same student is still the one signed in here. */
  stillMe: () => Promise<boolean>;
  now: () => number;
  later: (run: () => void, ms: number) => unknown;
  /** The server disagreed with what the page said, so the page should load the set again. */
  onSurprise?: (set: string) => void;
}
const DAY = 86_400_000;
/** The server takes nothing older. */
const KEEP = 30 * DAY;
const AT_ONCE = 20;
const FIRST_WAIT = 1500;
const LONGEST_WAIT = 30_000;

/**
 * Keeps every answer in this browser until the server says it's saved, then removes it. Kept by student, so on a
 * shared computer nobody's answers are ever shown to, or sent as, someone else.
 */
export class Outbox {
  private readonly key: string;
  private readonly parts: Parts;
  private readonly listeners = new Set<() => void>();
  private state: OutboxState = { waiting: 0, stuck: false, signedOut: false, tooLate: 0 };
  /** Used if the browser won't store anything. */
  private spare: Waiting[] | null = null;
  private sending = false;
  private wait = FIRST_WAIT;
  private closed = false;
  /** Another try is already planned. */
  private waking = false;

  constructor(student: string, parts: Parts) {
    this.key = `class-outbox:${student}`;
    this.parts = parts;
    this.write(this.read().filter((w) => parts.now() - w.at < KEEP));
  }

  /** For React's useSyncExternalStore. */
  readonly subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };
  readonly get = () => this.state;

  waitingFor = (set: string) => this.read().filter((w) => w.set === set);

  /** Stored before this returns, so closing the page straight after an answer can't undo it. */
  add(deed: Omit<Waiting, "key" | "at">) {
    this.write([...this.read(), { ...deed, key: crypto.randomUUID(), at: this.parts.now() }]);
    void this.flush();
  }

  /** Tries to send everything, in the order it happened. */
  readonly flush = async () => {
    if (this.sending || this.closed) return;
    this.sending = true;
    try {
      for (let all = this.read(); all.length && !this.closed; all = this.read()) {
        const { set } = all[0];
        const next = all.filter((w) => w.set === set).slice(0, AT_ONCE);
        let reply = await this.deliver(set, next);
        // One bad deed mustn't block the good ones.
        if (!reply.ok && reply.problem === "bad-request" && next.length > 1) reply = await this.deliver(set, [next[0]]);
        const heard = reply.ok ? reply.data.results : [];
        if (reply.ok && next.some((w) => heard.some((r) => r.key === w.key))) {
          this.wait = FIRST_WAIT;
          this.settle(next, reply.data);
        } else if (reply.ok) {
          // It answered without mentioning any of these, so they aren't saved.
          return this.tryLater();
        } else if (reply.problem === "signed-out" || reply.problem === "not-allowed") {
          return this.update({ signedOut: true });
        } else if (reply.problem === "not-found" && !(await this.parts.stillMe())) {
          // Someone else is signed in, to whom the server says nothing about this student's work. Keep it.
          return this.update({ signedOut: true });
        } else if (reply.problem === "not-found" || reply.problem === "bad-request") {
          // The homework was deleted, or this can never be saved.
          this.remove(reply.problem === "not-found" ? next : [next[0]]);
        } else {
          return this.tryLater();
        }
      }
      this.update({ stuck: false, signedOut: false });
    } finally {
      this.sending = false;
    }
  };

  /** Undoes `close`. */
  open() {
    this.closed = false;
  }

  /** Stops sending, when the student leaves. What's waiting stays for next time. */
  close() {
    this.closed = true;
  }

  private tryLater() {
    this.update({ stuck: true });
    if (this.waking) return;
    this.waking = true;
    this.parts.later(() => {
      this.waking = false;
      void this.flush();
    }, this.wait);
    this.wait = Math.min(LONGEST_WAIT, this.wait * 2);
  }

  private deliver(set: string, deeds: Waiting[]) {
    const now = this.parts.now();
    return this.parts.send(
      set,
      deeds.map(({ key, problem, hints, response, seconds, at }) => {
        const ago = Math.min(KEEP, Math.max(0, Math.round(now - at)));
        return { key, problem, hints, response, seconds, ago };
      }),
    );
  }

  private settle(sent: Waiting[], { results }: DeedsSaved) {
    const done = sent.filter((w) => results.some((r) => r.key === w.key));
    this.remove(done);
    const late = results.filter((r) => r.closed).length;
    this.update({ stuck: false, signedOut: false, tooLate: this.state.tooLate + late });
    const surprise = done.find((w) => {
      const said = results.find((r) => r.key === w.key)!.checked?.correct;
      return w.said !== null && said !== undefined && said !== w.said;
    });
    if (surprise) this.parts.onSurprise?.(surprise.set);
  }

  private remove(gone: Waiting[]) {
    const keys = new Set(gone.map((w) => w.key));
    this.write(this.read().filter((w) => !keys.has(w.key)));
  }

  private read(): Waiting[] {
    if (this.spare) return this.spare;
    try {
      const saved: unknown = JSON.parse(this.parts.storage.getItem(this.key) ?? "[]");
      return Array.isArray(saved) ? (saved as Waiting[]) : [];
    } catch {
      return [];
    }
  }

  private write(all: Waiting[]) {
    if (!this.spare)
      try {
        if (all.length) this.parts.storage.setItem(this.key, JSON.stringify(all));
        else this.parts.storage.removeItem(this.key);
      } catch {
        this.spare = all;
      }
    else this.spare = all;
    this.update({ waiting: all.length });
  }

  private update(change: Partial<OutboxState>) {
    const next = { ...this.state, ...change };
    if ((Object.keys(next) as (keyof OutboxState)[]).every((k) => next[k] === this.state[k])) return;
    this.state = next;
    for (const l of this.listeners) l();
  }
}
