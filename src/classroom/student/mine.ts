import type { Leaving } from "../../components/site/SignOut";
import type { StudentHome } from "../../core/classApi";
import { saveMine } from "../../core/nicknamePass";
import { SESSION_CHANNEL } from "../../core/signedIn";
import { getHome, sendDeeds, signOut, type Problem, type Reply } from "../api";
import { tellOtherTabs } from "../useSession";
import { Outbox } from "./outbox";

export interface MineState {
  /** Stays after a sign-in runs out, so that a student in the middle of a set can sign in again and carry on. */
  home: StudentHome | null;
  /** Whether `home` is still known to be the signed-in student's. Nothing personal is shown on a list if not. */
  sure: boolean;
  /** Work has been saved, or someone has signed in or out, since `home` was fetched. */
  stale: boolean;
  problem: Problem | null;
  outbox: Outbox | null;
  /** Goes up when the server's answer to something differs from what the page said. */
  surprises: number;
}
interface Parts {
  getHome: () => Promise<Reply<StudentHome>>;
  signOut: () => Promise<Reply<unknown>>;
  makeOutbox: (student: string, onSurprise: () => void) => Outbox;
  /** For games in this browser, which never ask who is signed in. */
  keepNickname: (nickname: StudentHome["nickname"]["approved"]) => void;
  tell: () => void;
}

/** The signed-in student's homework, progress and unsent answers, shared by every page that shows them. */
export function makeMine(parts: Parts) {
  let state: MineState = { home: null, sure: false, stale: true, problem: null, outbox: null, surprises: 0 };
  let running: Promise<void> | null = null;
  /** Goes up when someone may have signed in or out, which makes any answer still on its way useless. */
  let changes = 0;
  const listeners = new Set<() => void>();
  const update = (change: Partial<MineState>) => {
    state = { ...state, ...change };
    for (const l of listeners) l();
  };

  /** Only ever one box for a student, so nothing is sent twice at once. */
  function boxFor(id: string): Outbox {
    if (state.outbox && state.home?.id === id) return state.outbox;
    state.outbox?.close();
    const outbox = parts.makeOutbox(id, () => update({ surprises: state.surprises + 1 }));
    let waiting = outbox.get().waiting;
    outbox.subscribe(() => {
      const before = waiting;
      waiting = outbox.get().waiting;
      if (before && !waiting && state.outbox === outbox) update({ stale: true });
    });
    void outbox.flush(); // anything left from last time
    return outbox;
  }

  async function fetchHome() {
    for (;;) {
      const asked = changes;
      const reply = await parts.getHome();
      if (asked !== changes) continue;
      if (reply.ok) {
        const outbox = boxFor(reply.data.id);
        parts.keepNickname(reply.data.nickname.approved);
        return update({ home: reply.data, outbox, sure: true, stale: false, problem: null });
      }
      const out = reply.problem === "signed-out" || reply.problem === "not-allowed";
      if (out) parts.keepNickname(null); // nobody's nickname is left for the next person
      return update({ problem: reply.problem, stale: false, ...(out && { sure: false }) });
    }
  }

  const mine = {
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    get: () => state,

    /** Asks the server now. */
    load: () => (running ??= fetchHome().finally(() => (running = null))),
    /** Asks only if there's a reason to. */
    freshen: async () => {
      if (!state.home || !state.sure || state.stale || state.problem) await mine.load();
    },
    /** A set has been opened, so the lists may have changed. They're fetched again when one is next on the screen. */
    outdate: () => update({ stale: true }),
    flush: () => void state.outbox?.flush(),

    /** Someone signed in or out in this browser, perhaps in another tab. */
    changed() {
      changes++;
      update({ sure: false, stale: true, problem: null });
    },

    /** Nobody here may see the last student's work any more. Their unsent answers wait in the browser. */
    forget() {
      state.outbox?.close();
      changes++;
      update({ home: null, outbox: null, sure: false, stale: true, problem: null });
    },

    async leave(anyway: boolean): Promise<Leaving> {
      // On Play, say, nobody has asked yet which student this is.
      if (!state.outbox) await mine.load();
      const waiting = state.outbox?.get().waiting ?? 0;
      if (waiting && !anyway) return waiting;
      if (!(await parts.signOut()).ok) return "failed";
      mine.forget();
      parts.keepNickname(null);
      parts.tell();
      return "left";
    },
  };
  return mine;
}
export type Mine = ReturnType<typeof makeMine>;

export const mine: Mine = makeMine({
  getHome,
  signOut,
  makeOutbox: (id, onSurprise) =>
    new Outbox(id, {
      storage: localStorage,
      send: sendDeeds,
      stillMe: async () => {
        const now = await getHome();
        return now.ok && now.data.id === id;
      },
      now: Date.now,
      later: (run, ms) => setTimeout(run, ms),
      onSurprise,
    }),
  keepNickname: saveMine,
  tell: tellOtherTabs,
});
new BroadcastChannel(SESSION_CHANNEL).onmessage = () => mine.changed();
window.addEventListener("online", mine.flush);
