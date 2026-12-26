import { beforeEach, describe, expect, it } from "vitest";
import type { Deed, DeedsSaved } from "../../core/classApi";
import type { Reply } from "../api";
import { Outbox } from "./outbox";

let store: Map<string, string>;
let sent: { set: string; deeds: Deed[] }[];
let answers: (Reply<DeedsSaved> | "ok" | ((deeds: Deed[]) => Reply<DeedsSaved>))[];
let timers: { run: () => void; ms: number }[];
let now: number;
let stillMe: boolean;

beforeEach(() => {
  stillMe = true;
  [store, sent, answers, timers, now] = [new Map(), [], [], [], 1_000_000];
});
const offline: Reply<DeedsSaved> = { ok: false, problem: "offline" };
const saved = (deeds: Deed[], correct = true): Reply<DeedsSaved> => ({
  ok: true,
  data: { results: deeds.map((d) => ({ key: d.key, checked: { correct, skills: [] } })) },
});
const make = (student = "a", onSurprise?: (set: string) => void) =>
  new Outbox(student, {
    storage: {
      getItem: (k) => store.get(k) ?? null,
      setItem: (k, v) => void store.set(k, v),
      removeItem: (k) => void store.delete(k),
    },
    stillMe: async () => stillMe,
    now: () => now,
    later: (run, ms) => timers.push({ run, ms }),
    send: async (set, deeds) => {
      sent.push({ set, deeds });
      const reply = answers.shift() ?? "ok";
      return reply === "ok" ? saved(deeds) : typeof reply === "function" ? reply(deeds) : reply;
    },
    onSurprise,
  });
const deed = (problem: number, set = "s1") => ({
  set,
  problem,
  hints: 0,
  response: { problem },
  seconds: 1,
  said: true,
});
const settle = () => new Promise((r) => setTimeout(r, 0));

describe("the outbox", () => {
  it("stores an answer before sending it, and removes it only once it's saved", async () => {
    const box = make();
    box.add(deed(0));
    expect(JSON.parse(store.get("class-outbox:a")!)).toHaveLength(1);
    expect(box.get().waiting).toBe(1);
    await settle();
    expect(store.size).toBe(0);
    expect(box.get()).toEqual({ waiting: 0, stuck: false, signedOut: false, tooLate: 0 });
  });

  it("keeps trying, less and less often, with the same keys and in order", async () => {
    answers = [offline, offline, offline];
    const box = make();
    box.add(deed(0));
    await settle();
    // Trying at once for a new answer doesn't add a second timer.
    box.add(deed(1));
    await settle();
    expect(box.get()).toMatchObject({ waiting: 2, stuck: true });
    timers.at(-1)!.run();
    await settle();
    expect(timers.map((t) => t.ms)).toEqual([1500, 3000]);
    now += 60_000;
    await box.flush();
    expect(box.get()).toMatchObject({ waiting: 0, stuck: false });
    const last = sent.at(-1)!.deeds;
    expect(last.map((d) => [d.problem, d.ago])).toEqual([
      [0, 60_000],
      [1, 60_000],
    ]);
    expect(last[0].key).toBe(sent[0].deeds[0].key);
  });

  it("picks up again after the page is closed, for the same student only", async () => {
    answers = [offline];
    make().add(deed(0));
    await settle();
    const neighbour = make("b");
    await neighbour.flush();
    expect(neighbour.get().waiting).toBe(0);
    expect(sent).toHaveLength(1);
    const back = make();
    expect(back.waitingFor("s1")).toHaveLength(1);
    await back.flush();
    expect(sent).toHaveLength(2);
    expect(store.size).toBe(0);
  });

  it("waits when they're signed out, and sends the rest after", async () => {
    answers = [{ ok: false, problem: "signed-out" }];
    const box = make();
    box.add(deed(0));
    await settle();
    expect(box.get()).toMatchObject({ waiting: 1, signedOut: true });
    expect(timers).toHaveLength(0);
    await box.flush();
    expect(box.get()).toMatchObject({ waiting: 0, signedOut: false });
  });

  it("keeps a student's work when someone else signs in, though the server says it doesn't know it", async () => {
    answers = [{ ok: false, problem: "not-found" }];
    stillMe = false;
    const box = make();
    box.add(deed(0));
    await settle();
    expect(box.get()).toMatchObject({ waiting: 1, signedOut: true });
    stillMe = true;
    await box.flush();
    expect(box.get()).toMatchObject({ waiting: 0, signedOut: false });
  });

  it("gives up on deleted homework, and doesn't let one bad answer block the rest", async () => {
    const bad: Reply<DeedsSaved> = { ok: false, problem: "bad-request" };
    answers = [offline, offline, offline, { ok: false, problem: "not-found" }, bad, bad];
    const box = make();
    for (const d of [deed(0, "gone"), deed(1), deed(2)]) {
      box.add(d);
      await settle();
    }
    await box.flush();
    expect(box.get().waiting).toBe(0);
    expect(sent.at(-1)!.deeds.map((d) => d.problem)).toEqual([2]);
  });

  it("says when the server disagrees, or an answer came too late", async () => {
    const surprises: string[] = [];
    const box = make("a", (s) => surprises.push(s));
    answers = [
      (deeds) => saved(deeds, false),
      ([d]) => ({ ok: true, data: { results: [{ key: d.key, checked: null, closed: true }] } }),
    ];
    box.add(deed(0));
    await settle();
    expect(surprises).toEqual(["s1"]);
    box.add(deed(1));
    await settle();
    expect(box.get()).toMatchObject({ waiting: 0, tooLate: 1 });
  });

  it("keeps anything the server didn't mention, without asking over and over", async () => {
    answers = [saved([])];
    const box = make();
    box.add(deed(0));
    await settle();
    expect(box.get()).toMatchObject({ waiting: 1, stuck: true });
    expect([sent.length, timers.length]).toEqual([1, 1]);
  });

  it("still works when the browser stores nothing", async () => {
    const box = new Outbox("a", {
      storage: {
        getItem: () => null,
        setItem: () => {
          throw new Error("full");
        },
        removeItem: () => {},
      },
      stillMe: async () => true,
      now: () => now,
      later: () => {},
      send: async (_, deeds) => saved(deeds),
    });
    box.add(deed(0));
    expect(box.get().waiting).toBe(1);
    await settle();
    expect(box.get().waiting).toBe(0);
  });
});
