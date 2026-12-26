/** For tests only: a game driven by hand. */
import { streamFor } from "../../core/math";
import { defaultsOf } from "../../core/params";
import type { GameEvent } from "../../multiplayer/game";
import game from "./index";
import type { Action } from "./rules";
import type { Card, State } from "./state";

export type Setup = {
  players?: number;
  teams?: (string | undefined)[];
  config?: object;
  seed?: number;
  prompt?: string;
};
type NoRound<A> = A extends unknown ? Omit<A, "round"> : never;

/** A game driven by hand. The first prompt is always 3(x − 2) unless told otherwise. */
export class Table {
  state: State;
  now = 0;
  step = 0;
  notes: string[] = [];
  readonly seed: number;
  constructor({
    players = 4,
    teams = [],
    config = {},
    seed = 1,
    prompt = "3(x-2) = 3x-6 | 3x-2 | 3x+6 | x-6",
  }: Setup = {}) {
    this.seed = seed;
    this.state = game.init({
      config: { ...defaultsOf(game.config), customPrompts: prompt, ...config } as never,
      players: Array.from({ length: players }, (_, i) => ({
        id: `p${i + 1}`,
        name: `Name ${i + 1}`,
        ...(teams[i] && { teamId: teams[i] }),
      })),
      now: 0,
      rng: streamFor("init", seed),
    });
  }
  send(e: GameEvent<Action>) {
    const r = game.reduce(this.state, e, { now: this.now, rng: streamFor(`s${this.step}`, this.seed) });
    if (r.state !== this.state) this.step++;
    this.state = r.state;
    this.notes.push(...(r.effects ?? []).map((n) => n.text));
    return this;
  }
  act(id: string, action: NoRound<Action>) {
    return this.send({ type: "action", playerId: id, action: { ...action, round: this.state.round } as Action });
  }
  fake(id: string, text: string) {
    return this.act(id, { type: "submit", text }).act(id, { type: "lock" });
  }
  skip() {
    return this.send({ type: "host", command: "skip" });
  }
  to(phase: State["phase"]) {
    for (let i = 0; this.state.phase !== phase; i++) {
      if (i > 200) throw new Error(`Never reached ${phase}`);
      this.skip();
    }
    return this;
  }
  wait(ms: number) {
    this.now += ms;
    return this.send({ type: "tick" });
  }
  view(id: string) {
    return game.viewForPlayer(this.state, id);
  }
  get host() {
    return game.viewForHost(this.state);
  }
  podOf(id: string) {
    return this.state.pods.find((p) => p.players.includes(id))!;
  }
  cardOf(id: string, test: (c: Card) => boolean) {
    return this.podOf(id).cards.findIndex(test);
  }
  vote(id: string, card: number) {
    return this.act(id, { type: "vote", card }).act(id, { type: "lockVote" });
  }
  voteFor(id: string, author: string | "real") {
    return this.vote(
      id,
      this.cardOf(id, (c) => (author === "real" ? c.kind === "real" : c.authors.includes(author))),
    );
  }
  /** The writing step of a later round. */
  toRound(n: number, phase: State["phase"] = "write") {
    while (this.state.round < n) this.skip();
    return this.to(phase);
  }
}
