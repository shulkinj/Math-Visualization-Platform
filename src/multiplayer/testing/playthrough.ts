import { mulberry32, streamFor } from "../../core/math";
import { defaultsOf } from "../../core/params";
import type { AnyGame, GameEvent } from "../game";
import { LIMITS } from "../protocol";
import { findLeak } from "./leaks";

/**
 * Plays a whole game with bots and no network, checking what every game must keep to: state survives JSON,
 * views fit in one message, nothing secret leaks, and the same seed plays out the same way.
 * Returns the final state and the largest view, in bytes.
 */
export function playThrough(
  def: AnyGame,
  {
    seed,
    players,
    config = {},
    teams,
    maxSteps = 5000,
  }: { seed: number; players: number; config?: object; teams?: number; maxSteps?: number },
) {
  const ids = Array.from({ length: players }, (_, i) => `player${i + 1}`);
  const botRng = mulberry32(seed ^ 0x5eed);
  let now = 0;
  let step = 0;
  let biggestView = 0;
  const ctx = () => ({ now, rng: streamFor(`step:${step}`, seed) });
  let state: unknown = def.init({
    config: { ...defaultsOf(def.config), ...config },
    players: ids.map((id, i) => ({ id, name: `Player ${i + 1}`, ...(teams && { teamId: `team${i % teams}` }) })),
    ...ctx(),
  });

  const apply = (event: GameEvent<unknown>) => {
    const before = JSON.stringify(state);
    const next = def.reduce(state, event, ctx());
    if (JSON.stringify(state) !== before) throw new Error(`reduce changed the old state on "${event.type}"`);
    if (next.state === state) return;
    state = next.state;
    step++;
    const text = JSON.stringify(state);
    if (JSON.stringify(JSON.parse(text)) !== text) throw new Error("State doesn't survive JSON");
    for (const id of ids) {
      const view = JSON.stringify(def.viewForPlayer(state, id));
      biggestView = Math.max(biggestView, view.length);
      if (view.length > LIMITS.messageBytes - 1024) throw new Error(`View is too big: ${view.length} bytes`);
      const leak = findLeak(def, state, ids, id, view);
      if (leak) throw new Error(`${id} can see ${leak}'s secret`);
    }
    const leak = findLeak(def, state, ids, null, JSON.stringify(def.viewForHost(state)));
    if (leak) throw new Error(`The projector shows ${leak}'s secret`);
  };

  while (!def.isFinished(state)) {
    if (step > maxSteps) throw new Error("The game never ends");
    const before = state;
    for (const playerId of ids) {
      const raw: unknown = def.botAction(def.viewForPlayer(state, playerId), botRng);
      if (raw === null) continue;
      const action: unknown = def.parseAction(JSON.parse(JSON.stringify(raw)));
      if (action === null) throw new Error("The game refused its own bot's action");
      apply({ type: "action", playerId, action });
    }
    now += 1000;
    apply({ type: "tick" });
    if (state === before) apply({ type: "host", command: "skip" });
  }
  return { state, steps: step, biggestView, scores: def.scores(state) };
}
