import { create } from "zustand";
import { PlayerSession } from "../../multiplayer/playerSession";
import { createPlayerTransport, type KeyValue } from "../../multiplayer/transport";
import { messageOf, openWire } from "../connection";

/** sessionStorage belongs to one tab, so two tabs are two students, and a refresh is the same one. */
const storage: KeyValue | null = (() => {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
})();

interface PlayStore {
  session: PlayerSession | null;
  /** The code being joined, or the one that failed. */
  code: string | null;
  busy: boolean;
  problem: string | null;
  join(code: string): Promise<void>;
  reset(): void;
}

export const usePlayStore = create<PlayStore>((set, get) => ({
  session: null,
  code: null,
  busy: false,
  problem: null,
  join: async (code) => {
    if (get().busy || (get().session && get().code === code)) return;
    get().session?.dispose();
    set({ session: null, code, busy: true, problem: null });
    const session = new PlayerSession(createPlayerTransport(openWire, code, storage));
    try {
      await session.connect();
      set({ session, busy: false });
    } catch (e) {
      session.dispose();
      set({ busy: false, problem: messageOf(e) });
    }
  },
  reset: () => {
    get().session?.dispose();
    set({ session: null, code: null, problem: null });
  },
}));
