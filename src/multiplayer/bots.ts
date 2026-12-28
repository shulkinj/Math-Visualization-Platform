/**
 * Bots, for one person alone and for a room. Every game takes them, in one of two ways. A game with an option called
 * `bots` brings its own, and is told how many and how good (`botSkill`). For any other, the platform plays for them
 * here, through `soloAction` or `botAction`, giving each bot only its own player view.
 */
import type { ParamSchema } from "../core/types";
import { maxPodSize, type AnyGame, type BotLevel, type BotSkill } from "./game";

export interface Bots {
  count: number;
  skill: BotSkill;
}

export const LEVELS: BotLevel[] = ["easy", "medium", "hard"];
export const NO_BOTS: Bots = { count: 0, skill: "easy" };

/** What a game's own `botSkill` option calls each level. */
const OWN_SKILL: Record<BotSkill, string> = { easy: "novice", medium: "average", hard: "sharp", mixed: "mixed" };

export const bringsBots = (def: AnyGame): boolean => (def.config as ParamSchema).bots?.type === "number";

/** The most bots with these options. The platform's fill empty seats, and a full set of boards has fewer than this. */
export function mostBots(def: AnyGame, config: Record<string, unknown>): number {
  const { bots } = def.config as ParamSchema;
  return bots?.type === "number" ? bots.max : maxPodSize(def, config) - 1;
}

/** The options to start a board with. */
export const withBots = (def: AnyGame, config: Record<string, unknown>, { count, skill }: Bots) =>
  bringsBots(def) ? { ...config, bots: count, botSkill: OWN_SKILL[skill] } : config;

/** Long enough to look like thinking, and short enough not to keep anyone waiting. */
const THINK_MS = [500, 2000];

/** The platform's bots, thinking and moving. */
export class BotCrew {
  private readonly thinking = new Map<string, ReturnType<typeof setTimeout>>();
  private readonly def: AnyGame;
  private readonly skill: BotSkill;
  private readonly rng: () => number;
  /** Their own view now, or null if they've left. */
  private readonly viewOf: (id: string) => unknown;
  private readonly play: (id: string, action: unknown) => void;

  constructor(
    def: AnyGame,
    skill: BotSkill,
    rng: () => number,
    viewOf: (id: string) => unknown,
    play: (id: string, action: unknown) => void,
  ) {
    this.def = def;
    this.skill = skill;
    this.rng = rng;
    this.viewOf = viewOf;
    this.play = play;
  }

  /** Something changed, so every one of these bots that isn't already thinking looks at the game again. */
  wake(ids: readonly string[]) {
    for (const id of ids) {
      if (this.thinking.has(id)) continue;
      const wait = THINK_MS[0] + this.rng() * (THINK_MS[1] - THINK_MS[0]);
      this.thinking.set(
        id,
        setTimeout(() => {
          this.thinking.delete(id);
          const action = this.choose(id);
          if (action !== null) this.play(id, action);
        }, wait),
      );
    }
  }

  stop() {
    for (const t of this.thinking.values()) clearTimeout(t);
    this.thinking.clear();
  }

  private choose(id: string): unknown {
    const view = this.viewOf(id);
    if (view === null) return null;
    const { def, rng, skill } = this;
    if (!def.soloAction) return def.botAction(view, rng);
    // In a mix, levels go round: "bot1" is medium, "bot2" is hard.
    const level = skill === "mixed" ? LEVELS[Number(id.replace(/\D/g, "")) % LEVELS.length] : skill;
    return def.soloAction(view, { me: id, level, rng });
  }
}
