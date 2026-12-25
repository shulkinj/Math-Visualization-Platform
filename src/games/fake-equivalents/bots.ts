/** Practice bots and the simulator's bots. They see only what a student would. */
import { pick } from "../../core/math";
import { guessFake } from "./mutate";
import type { Action } from "./rules";
import { RANGE } from "./state";
import type { PlayerView } from "./views";

export function botAction(v: PlayerView, rng: () => number): Action | null {
  const { round } = v;
  if (v.write && !v.write.done) {
    if (v.write.fake) return { type: "lock", round };
    return { type: "submit", round, text: guessFake(rng, v.prompt.text, v.prompt.variable) };
  }
  if (v.vote && !v.vote.locked) {
    if (v.vote.testsLeft > 0 && rng() < 0.4) {
      const x = RANGE[0] + Math.floor(rng() * (RANGE[1] - RANGE[0] + 1));
      if (!v.vote.tests.some((t) => t.x === x)) return { type: "test", round, x };
    }
    if (v.vote.card !== null) return { type: "lockVote", round };
    const open = v.vote.cards.flatMap((c, i) => (c.flag ? [] : [i]));
    return { type: "vote", round, card: pick(rng, open) };
  }
  return null;
}
