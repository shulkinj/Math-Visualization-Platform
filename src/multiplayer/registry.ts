import type { AnyGame, AnyHostScreen, AnyPlayerScreen, GameMeta } from "./game";

/*
 * Auto-discovery, like core/registry.ts for visualizations: every folder in src/games/ with meta.ts,
 * index.ts, HostScreen.tsx and PlayerScreen.tsx is a game. Folders starting with "_" are skipped.
 *
 * Only meta.ts is loaded up front. A student's browser downloads just the PlayerScreen of the game being
 * played, and never the rules.
 */
const metaFiles = import.meta.glob<GameMeta>(["../games/*/meta.ts", "!../games/_*/**"], {
  eager: true,
  import: "default",
});
const games = import.meta.glob<AnyGame>(["../games/*/index.ts", "!../games/_*/**"], { import: "default" });
const hostScreens = import.meta.glob<AnyHostScreen>(["../games/*/HostScreen.tsx", "!../games/_*/**"], {
  import: "default",
});
const playerScreens = import.meta.glob<AnyPlayerScreen>(["../games/*/PlayerScreen.tsx", "!../games/_*/**"], {
  import: "default",
});

const metas = new Map<string, GameMeta>();
for (const [path, meta] of Object.entries(metaFiles)) {
  const folder = path.split("/").at(-2)!;
  if (meta.id !== folder) console.warn(`[games] meta.id "${meta.id}" does not match folder "${folder}".`);
  metas.set(folder, { ...meta, id: folder });
}

export const listGames = (): GameMeta[] =>
  [...metas.values()].sort((a, b) => a.topic.localeCompare(b.topic) || a.title.localeCompare(b.title));

export const getGameMeta = (id: string): GameMeta | undefined => metas.get(id);

/** Loads once per file. The same promise is returned each time, so it works with React's `use()`. */
function loader<T>(files: Record<string, () => Promise<T>>, file: string) {
  const cache = new Map<string, Promise<T>>();
  return (id: string): Promise<T> => {
    let p = cache.get(id);
    if (!p) {
      const load = files[`../games/${id}/${file}`];
      p = load ? load() : Promise.reject(new Error(`Unknown game "${id}"`));
      // A failed download (patchy Wi-Fi) shouldn't be remembered.
      p.catch(() => cache.delete(id));
      cache.set(id, p);
    }
    return p;
  };
}

export const loadGame = loader(games, "index.ts");
export const loadHostScreen = loader(hostScreens, "HostScreen.tsx");
export const loadPlayerScreen = loader(playerScreens, "PlayerScreen.tsx");
