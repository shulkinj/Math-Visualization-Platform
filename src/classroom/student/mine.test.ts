import { beforeEach, expect, it, vi } from "vitest";
import type { StudentHome } from "../../core/classApi";
import type { Reply } from "../api";
import type { makeMine as MakeMine } from "./mine";
import { Outbox } from "./outbox";

const home = (id: string): StudentHome => ({
  ...{ id, seat: 1, classLabel: "Period 2", gradebook: "done", now: 0, assignments: [] },
  nickname: { approved: { name: `Nick ${id}`, pass: "p" }, proposed: null, refused: false },
  progress: { underway: [], finished: [], last: null },
});
const answer = { set: "s", problem: 0, response: 1, said: true, hints: 0, seconds: 1 };

let makeMine: typeof MakeMine;
beforeEach(async () => {
  // The page's own copy is made as soon as the file is loaded.
  vi.stubGlobal("window", { addEventListener: () => {} });
  ({ makeMine } = await import("./mine"));
});

function setUp() {
  const here = {
    replies: [] as Reply<StudentHome>[],
    who: "ann" as string | null,
    asked: 0,
    online: true,
    saves: true,
  };
  const kept: (string | null)[] = [];
  const told = vi.fn();
  const saved = new Map<string, string>();
  const mine = makeMine({
    getHome: async () => {
      here.asked++;
      const { who } = here;
      await Promise.resolve();
      if (!here.online) return { ok: false, problem: "offline" };
      return who === null ? { ok: false, problem: "signed-out" } : { ok: true, data: home(who) };
    },
    signOut: async () => {
      here.who = null;
      return { ok: true, data: {} };
    },
    makeOutbox: (id, onSurprise) =>
      new Outbox(id, {
        storage: {
          getItem: (k) => saved.get(k) ?? null,
          setItem: (k, v) => void saved.set(k, v),
          removeItem: (k) => void saved.delete(k),
        },
        send: async (_, deeds) =>
          here.online && here.saves
            ? { ok: true, data: { results: deeds.map((d) => ({ key: d.key, checked: null })) } }
            : { ok: false, problem: "offline" },
        stillMe: async () => here.who === id,
        now: () => 0,
        later: () => {},
        onSurprise,
      }),
    keepNickname: (n) => void kept.push(n?.name ?? null),
    tell: told,
  });
  return { mine, here, kept, told };
}

it("asks once, however many pages want to know, and again only after work is saved", async () => {
  const { mine, here } = setUp();
  await Promise.all([mine.freshen(), mine.freshen(), mine.load()]);
  await mine.freshen();
  expect(here.asked).toBe(1);
  expect(mine.get()).toMatchObject({ home: { id: "ann" }, sure: true, stale: false });

  mine.get().outbox!.add(answer);
  await vi.waitFor(() => expect(mine.get().stale).toBe(true));
  expect(here.asked).toBe(1); // nobody is looking at a list yet
  await mine.freshen();
  expect(here.asked).toBe(2);
});

it("stops asking after a failure, keeping what it had, and tries again when a page next asks", async () => {
  const { mine, here } = setUp();
  await mine.load();
  here.online = false;
  await mine.load();
  expect(mine.get()).toMatchObject({ home: { id: "ann" }, sure: true, stale: false, problem: "offline" });
  here.online = true;
  await mine.freshen();
  expect(mine.get().problem).toBeNull();
});

it("never says it's sure about a student once someone else may have signed in", async () => {
  const { mine, here, kept } = setUp();
  await mine.load();
  const first = mine.get().outbox;
  here.who = "ben";
  mine.changed();
  expect(mine.get().sure).toBe(false);
  await mine.freshen();
  expect(mine.get()).toMatchObject({ home: { id: "ben" }, sure: true });
  expect(mine.get().outbox).not.toBe(first);
  expect(kept).toEqual(["Nick ann", "Nick ben"]);
});

it("drops an answer that was on its way when someone signed in", async () => {
  const { mine, here } = setUp();
  const asking = mine.load();
  here.who = "ben";
  mine.changed();
  await asking;
  expect(mine.get().home?.id).toBe("ben");
});

it("keeps the work of a student whose sign-in ran out, but isn't sure of them", async () => {
  const { mine, here, kept } = setUp();
  await mine.load();
  here.who = null;
  await mine.load();
  expect(mine.get()).toMatchObject({ home: { id: "ann" }, sure: false, problem: "signed-out" });
  expect(kept.at(-1)).toBeNull();
});

it("asks before signing out with unsaved answers, which then wait for the same student", async () => {
  const { mine, here, told } = setUp();
  await mine.load();
  here.saves = false;
  mine.get().outbox!.add(answer);
  expect(await mine.leave(false)).toBe(1);
  expect(here.who).toBe("ann");
  expect(await mine.leave(true)).toBe("left");
  expect(mine.get()).toMatchObject({ home: null, outbox: null, sure: false });
  expect(told).toHaveBeenCalledOnce();

  // The next student doesn't get them, and the first one does.
  here.who = "ben";
  await mine.freshen();
  expect(mine.get().outbox!.get().waiting).toBe(0);
  here.who = null;
  mine.forget();
  here.who = "ann";
  await mine.freshen();
  expect(mine.get().outbox!.get().waiting).toBe(1);
});
