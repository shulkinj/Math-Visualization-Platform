import { create } from "zustand";
import { readApproved } from "../../core/nicknamePass";
import type { AnyGame, BotSkill } from "../../multiplayer/game";
import { HostSession, readSnapshot, SNAPSHOT_KEY, type HostSnapshot } from "../../multiplayer/hostSession";
import type { NameMode } from "../../multiplayer/names";
import { RelayError } from "../../multiplayer/protocol";
import { loadGame } from "../../multiplayer/registry";
import { createHostTransport, type KeyValue } from "../../multiplayer/transport";
import { messageOf, openWire } from "../connection";

/** localStorage, or null where a school policy blocks it. */
const storage: KeyValue | null = (() => {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
})();

/** One person with bots, or everyone on their own device. */
export type Way = "alone" | "class";

interface HostStore {
  /** The switch at the top of every game's page. It stays as it was left, for the next game too. */
  way: Way;
  setWay(way: Way): void;
  /** The bots chosen for each game so far. How many is kept for each way of playing. */
  bots: Record<string, { skill?: BotSkill } & Partial<Record<Way, number>>>;
  setBots(gameId: string, bots: { skill?: BotSkill } & Partial<Record<Way, number>>): void;
  session: HostSession | null;
  /** A room from before a refresh that may still be open. */
  saved: HostSnapshot | null;
  busy: boolean;
  problem: string | null;
  nameMode: NameMode;
  /** The options chosen for each game so far. */
  configs: Record<string, Record<string, unknown>>;
  /** How many teams, for games that support them. 0 for none. */
  teams: number;
  setTeams(teams: number): void;
  setConfig(gameId: string, key: string, value: unknown): void;
  setNameMode(mode: NameMode): void;
  openRoom(): Promise<void>;
  resume(): Promise<void>;
  /** Forget the finished or unwanted room. */
  clear(): void;
}

/** Kept outside the pages, so moving between the game list and the lobby keeps the room open. */
export const useHostStore = create<HostStore>((set, get) => {
  const start = async (saved?: HostSnapshot) => {
    if (get().busy || get().session) return;
    set({ busy: true, problem: null });
    let session: HostSession | null = null;
    try {
      const def: AnyGame | undefined = saved?.game ? await loadGame(saved.game.id) : undefined;
      const transport = createHostTransport(openWire, saved);
      session = new HostSession({ transport, nameMode: get().nameMode, approved: readApproved, storage });
      await session.open(saved, def);
      set({ session, saved: null, busy: false, nameMode: session.nameMode });
    } catch (e) {
      session?.dispose();
      const gone = saved && e instanceof RelayError && (e.code === "no-room" || e.code === "bad-key");
      if (gone) storage?.removeItem(SNAPSHOT_KEY);
      set({
        busy: false,
        saved: gone ? null : get().saved,
        problem: gone ? "That room has closed. You can open a new one." : messageOf(e),
      });
    }
  };
  return {
    way: "alone",
    setWay: (way) => set({ way }),
    bots: {},
    setBots: (id, bots) => set((s) => ({ bots: { ...s.bots, [id]: { ...s.bots[id], ...bots } } })),
    session: null,
    saved: readSnapshot(storage),
    busy: false,
    problem: null,
    nameMode: "generated",
    configs: {},
    teams: 0,
    setTeams: (teams) => set({ teams }),
    setConfig: (id, key, value) =>
      set((s) => ({ configs: { ...s.configs, [id]: { ...s.configs[id], [key]: value } } })),
    setNameMode: (nameMode) => {
      get().session?.setNameMode(nameMode);
      set({ nameMode });
    },
    openRoom: () => start(),
    resume: () => start(get().saved ?? undefined),
    clear: () => {
      if (!get().session) storage?.removeItem(SNAPSHOT_KEY);
      set({ session: null, saved: null, problem: null });
    },
  };
});
