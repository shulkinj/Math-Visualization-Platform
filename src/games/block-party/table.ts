/** For tests only: a game driven by hand. */
import { streamFor } from "../../core/math";
import { defaultsOf } from "../../core/params";
import type { GameEvent } from "../../multiplayer/game";
import type { BoardMap, Move } from "./board";
import game from "./index";
import { makePod, type Pod, reducePod, type Seat } from "./pod";
import type { Action, Choice } from "./rules";
import { podOf } from "./state";

export class Table {
  state;
  now = 0;
  private step = 0;
  private readonly seed: number;
  constructor(players = 4, config: object = {}, seed = 1) {
    this.seed = seed;
    this.state = game.init({
      config: { ...defaultsOf(game.config), ...config } as never,
      players: Array.from({ length: players }, (_, i) => ({ id: `p${i + 1}`, name: `Name ${i + 1}` })),
      now: 0,
      rng: streamFor("init", seed),
    });
  }
  send(e: GameEvent<Action>) {
    this.state = game.reduce(this.state, e, { now: this.now, rng: streamFor(`s${this.step++}`, this.seed) }).state;
    return this;
  }
  wait(ms: number) {
    this.now += ms;
    return this.send({ type: "tick" });
  }
  skip() {
    return this.send({ type: "host", command: "skip" });
  }
  choose(choice: Choice) {
    return this.send({ type: "host", command: "choose", choice });
  }
  /** Adds moves to a player's plan. */
  plan(id: string, ...moves: Move[]) {
    for (const move of moves) {
      const action: Action = { type: "add", pod: this.pod(id).id, level: this.state.level, run: this.seat(id).run, move }; // prettier-ignore
      this.send({ type: "action", playerId: id, action });
    }
    return this;
  }
  pod(id: string) {
    return podOf(this.state, id)!;
  }
  seat(id: string): Seat {
    return this.pod(id).seats.find((s) => s.player === id)!;
  }
  view(id: string) {
    return game.viewForPlayer(this.state, id);
  }
  get host() {
    return game.viewForHost(this.state);
  }
}

/** One started pod on a map of your own. Players are a, b, c…; null is a drone. */
export function podOn(map: BoardMap, seats: (string | null)[], over: Partial<Pod> = {}): Pod {
  const solvable = { ...map, slots: map.slots.map((s) => ({ ...s })) };
  const pod = makePod({
    id: 1,
    name: "Pod 1",
    tier: null,
    championship: false,
    level: 1,
    seed: 5,
    map: solvable,
    turnMs: 20_000,
    seats: seats.map((player) => ({ player })),
  });
  return { ...reducePod(pod, { type: "start" }, 0), ...over };
}

export const plan = (p: Pod, player: string, moves: Move | Move[], now = p.since) =>
  [moves].flat().reduce((q, move) => reducePod(q, { type: "add", player, run: q.seats.find((s) => s.player === player)!.run, move }, now), p); // prettier-ignore
/** Long enough after the last change for a turn that's ready to go. */
export const settle = (p: Pod, now = p.since + 5000) => reducePod(p, { type: "tick" }, now);
