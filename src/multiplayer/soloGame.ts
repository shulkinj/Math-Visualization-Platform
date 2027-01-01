/**
 * One person against bots, entirely in their own browser: no room, no relay, nothing sent anywhere. It runs the same
 * rules as a class game. Each bot is given only its own player view, so it knows no more than a student would.
 */
import { streamFor } from "../core/math";
import { resolveParams } from "../core/params";
import type { ParamSchema } from "../core/types";
import { BotCrew, bringsBots, withBots, type Bots } from "./bots";
import type { AnyGame, GameEvent, GamePlayer, PhaseInfo } from "./game";
import { botNames, generateName } from "./names";

export interface SoloOptions {
  def: AnyGame;
  config: Record<string, unknown>;
  bots: Bots;
  seed: number;
  now?: () => number;
}

const ME = "you";
const TICK_MS = 250;

export class SoloGame {
  readonly me = ME;
  readonly players: GamePlayer[];
  /** The latest thing the game told the person, and how many there have been. */
  note: { n: number; text: string } | null = null;
  readonly gameId: string;
  /** Different for every game played. */
  readonly id: string;

  private readonly def: AnyGame;
  private readonly seed: number;
  private readonly now: () => number;
  private readonly crew: BotCrew;
  private readonly startedAt: number;
  private readonly listeners = new Set<() => void>();
  private ticking: ReturnType<typeof setInterval> | undefined;
  private state: unknown;
  private step = 0;
  private version = 0;

  constructor({ def, config, bots, seed, now = Date.now }: SoloOptions) {
    this.def = def;
    this.gameId = def.meta.id;
    this.id = `${def.meta.id}:${seed}`;
    this.seed = seed;
    this.now = now;
    this.startedAt = now();
    this.crew = new BotCrew(
      def,
      bots.skill,
      streamFor("solo:bots", seed),
      (id) => def.viewForPlayer(this.state, id),
      this.play,
    );
    const names = streamFor("solo:names", seed);
    this.players = [
      { id: ME, name: generateName(names) },
      ...botNames(names, bringsBots(def) ? 0 : bots.count).map((name, i) => ({ id: `bot${i + 1}`, name })),
    ];
    this.state = def.init({
      config: withBots(def, resolveParams(def.config as ParamSchema, config), bots) as never,
      players: this.players,
      now: this.clock(),
      rng: streamFor("solo:init", seed),
    });
  }

  /** Start the clock and the bots. Calling it again does nothing. */
  run() {
    this.ticking ??= setInterval(() => this.apply({ type: "tick" }), TICK_MS);
    this.wakeBots();
  }

  stop() {
    clearInterval(this.ticking);
    this.ticking = undefined;
    this.crew.stop();
  }

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => void this.listeners.delete(fn);
  };
  getVersion = () => this.version;

  /** What the person sees. */
  get view(): unknown {
    return this.def.viewForPlayer(this.state, ME);
  }
  get phase(): PhaseInfo {
    return this.def.phase(this.state, ME);
  }
  get finished(): boolean {
    return this.def.isFinished(this.state);
  }

  /** Everyone, best first. */
  get standings(): { id: string; name: string; score: number }[] {
    const scores = this.def.scores(this.state);
    return this.players.map((p) => ({ ...p, score: scores[p.id] ?? 0 })).sort((a, b) => b.score - a.score);
  }

  remainingMs = (): number | null => {
    const { endsAt } = this.phase;
    return endsAt === null ? null : Math.max(0, endsAt - this.clock());
  };

  act = (raw: unknown) => this.play(ME, raw);

  /** Go on without waiting for the timer. Not while there's something to choose. */
  skip = () => {
    if (!this.phase.choosing) this.apply({ type: "host", command: "skip" });
  };

  private clock = () => this.now() - this.startedAt;

  private play = (playerId: string, raw: unknown) => {
    const action: unknown = this.def.parseAction(raw);
    if (action !== null) this.apply({ type: "action", playerId, action });
  };

  private apply(event: GameEvent<unknown>) {
    if (this.finished) return;
    const rng = streamFor(`solo:${this.step}`, this.seed);
    const { state, effects = [] } = this.def.reduce(this.state, event, { now: this.clock(), rng });
    const told = effects.filter((e) => e.to === ME || e.to === "all").at(-1);
    if (state === this.state && !told) return;
    if (told) this.note = { n: (this.note?.n ?? 0) + 1, text: told.text };
    if (state !== this.state) this.step++;
    this.state = state;
    this.version++;
    if (this.finished) this.stop();
    else if (this.ticking !== undefined) this.wakeBots();
    for (const fn of [...this.listeners]) fn();
  }

  private wakeBots() {
    this.crew.wake(this.players.slice(1).map((p) => p.id));
  }
}
