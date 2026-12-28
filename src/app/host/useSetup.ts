import { use } from "react";
import { loadGame } from "../../multiplayer/registry";
import { useHostStore, type Way } from "./hostStore";
import { setupOf } from "./setup";

/** A game and the choices made for it so far. */
export function useSetup(gameId: string, way: Way) {
  const def = use(loadGame(gameId));
  const { configs, bots } = useHostStore();
  return { def, ...setupOf(def, way, configs[gameId], bots[gameId]) };
}
