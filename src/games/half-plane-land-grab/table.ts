/** For tests and the FX lab only: a game driven by hand. */
import { streamFor, type HalfPlane } from "../../core/math";
import { defaultsOf } from "../../core/params";
import type { GameEvent } from "../../multiplayer/game";
import game from "./index";
import { FREE, indexOf, type Claim, type Point } from "./map";
import type { Action } from "./rules";
import type { State } from "./state";

export interface Setup {
  players?: number;
  names?: string[];
  teams?: string[];
  config?: object;
  seed?: number;
}

/** "3/2 through (-2,1), above, dashed" without the ceremony. */
export const fence = (
  stake: Point,
  [rise, run]: [number, number],
  side: 1 | -1 = 1,
  boundary: HalfPlane["boundary"] = "solid",
): HalfPlane => ({ stake, dir: { rise, run }, side, boundary });

export class Table {
  state: State;
  now = 0;
  step = 0;
  notes: string[] = [];
  readonly seed: number;
  constructor({ players = 4, names = [], teams = [], config = {}, seed = 1 }: Setup = {}) {
    this.seed = seed;
    this.state = game.init({
      config: { ...defaultsOf(game.config), ...config } as never,
      players: Array.from({ length: players }, (_, i) => ({
        id: `p${i + 1}`,
        name: names[i] ?? `Name ${i + 1}`,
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
  claim(id: string, claim: Claim, type: "draft" | "lock" = "lock") {
    return this.send({ type: "action", playerId: id, action: { type, round: this.state.round, claim } });
  }
  unlock(id: string) {
    return this.send({ type: "action", playerId: id, action: { type: "unlock", round: this.state.round } });
  }
  skip() {
    return this.send({ type: "host", command: "skip" });
  }
  to(phase: State["phase"], round = this.state.round) {
    for (let i = 0; this.state.phase !== phase || this.state.round < round; i++) {
      if (i > 200 || this.state.phase === "over") throw new Error(`Never reached ${phase} in round ${round}`);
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
  view(id: string) {
    return game.viewForPlayer(this.state, id);
  }
  get host() {
    return game.viewForHost(this.state);
  }
  player(id: string) {
    return this.state.players.find((p) => p.id === id)!;
  }
  hq(id: string): Point {
    return this.player(id).hq!;
  }
  /** Redraw the map: everything free and worth 1, except these. */
  redraw(owned: Record<number, Point[]>, values: [Point, number][] = []) {
    const { half } = this.state;
    const owner = this.state.owner.map(() => FREE);
    const value = this.state.value.map(() => 1);
    for (const [g, points] of Object.entries(owned)) for (const p of points) owner[indexOf(half, p)] = Number(g);
    for (const [p, v] of values) value[indexOf(half, p)] = v;
    this.state = { ...this.state, owner, value };
    return this;
  }
}
