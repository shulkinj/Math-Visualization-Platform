/** For tests only: a game driven by hand. */
import { packZone, unpackZone } from "../../core/life";
import { streamFor } from "../../core/math";
import { defaultsOf } from "../../core/params";
import type { GameEvent } from "../../multiplayer/game";
import game from "./index";
import type { Action } from "./rules";
import type { Phase, State } from "./state";

export interface Setup {
  players?: number;
  /** Each player's team, in order. */
  teams?: (string | undefined)[];
  config?: object;
  seed?: number;
}

export class Table {
  state: State;
  now = 0;
  step = 0;
  notes: string[] = [];
  readonly seed: number;
  constructor({ players = 3, teams = [], config = {}, seed = 1 }: Setup = {}) {
    this.seed = seed;
    this.state = game.init({
      config: { ...defaultsOf(game.config), ...config } as never,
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
  act(playerId: string, action: Action) {
    return this.send({ type: "action", playerId, action });
  }
  place(id: string, cells: number[], type: "draft" | "lock" = "lock") {
    return this.act(id, { type, round: this.state.round, cells: packZone(cells) });
  }
  /** Cells in a zone that aren't wild. */
  free(count: number, from = 0): number[] {
    const wild = unpackZone(this.state.wild)!;
    return Array.from({ length: 64 - from }, (_, i) => i + from).filter((i) => !wild.includes(i)).slice(0, count); // prettier-ignore
  }
  skip() {
    return this.send({ type: "host", command: "skip" });
  }
  to(phase: Phase, round = this.state.round) {
    for (let i = 0; this.state.phase !== phase || this.state.round < round; i++) {
      if (i > 100 || this.state.phase === "over") throw new Error(`Never reached ${phase} in round ${round}`);
      this.skip();
    }
    return this;
  }
  wait(ms: number) {
    this.now += ms;
    return this.send({ type: "tick" });
  }
  join(id: string, back = false, teamId?: string) {
    return this.send({ type: "join", player: { id, name: `Name ${id}`, ...(teamId && { teamId }) }, back });
  }
  leave(id: string, gone = false) {
    return this.send({ type: "leave", playerId: id, gone });
  }
  view(id: string) {
    return game.viewForPlayer(this.state, id);
  }
  get host() {
    return game.viewForHost(this.state);
  }
  player(id: string) {
    return this.state.players.find((p) => p.id === id)!;
  }
}
