import { resolveParams } from "../../core/params";
import type { ParamSchema } from "../../core/types";
import { mostBots, withBots, type Bots } from "../../multiplayer/bots";
import type { AnyGame, BotSkill } from "../../multiplayer/game";
import type { Way } from "./hostStore";

export interface Setup {
  /** The options that matter most, and the others that do something right now. */
  main: ParamSchema;
  more: ParamSchema;
  values: Record<string, unknown>;
  bots: Bots;
  /** The fewest and most bots that work with these options. */
  range: [number, number];
  /** Things to say before starting. */
  notes: (players: number) => string[];
}

/** Every option the platform looks after itself. */
const OURS = ["bots", "botSkill"];

/** What a game's page shows for the choices made so far. The same choices serve both ways of playing. */
export function setupOf(
  def: AnyGame,
  way: Way,
  chosen: Record<string, unknown> = {},
  { skill = "easy", ...counts }: { skill?: BotSkill } & Partial<Record<Way, number>> = {},
): Setup {
  const alone = way === "alone";
  const { solo = {}, minPlayers, mainOptions } = def.meta;
  let schema = def.config as ParamSchema;
  if (alone) {
    // Leave out what needs a teacher, and start from what suits one person.
    const { leaveOut = {} } = solo;
    schema = Object.fromEntries(
      Object.entries(schema).map(([key, o]) =>
        o.type === "select" ? [key, { ...o, options: o.options.filter((x) => !leaveOut[key]?.includes(x)) }] : [key, o],
      ),
    );
  }
  const values = resolveParams(schema, { ...(alone && solo.config), ...chosen }) as Record<string, unknown>;
  // Nobody is there to press the teacher's buttons.
  if (alone && "autoAdvance" in schema) values.autoAdvance = true;

  const puzzle = alone && solo.bots === 0;
  const most = puzzle ? 0 : mostBots(def, values);
  const fewest = alone && !puzzle ? Math.max(1, minPlayers - 1) : 0;
  const count = Math.max(fewest, Math.min(most, counts[way] ?? (alone ? (solo.bots ?? 3) : 0)));
  const bots = { count, skill };

  const shown = Object.entries(schema).filter(
    ([key]) => !OURS.includes(key) && !(alone && key === "autoAdvance") && !def.hidesOption?.(key, values as never),
  );
  return {
    main: Object.fromEntries(shown.filter(([key]) => mainOptions.includes(key))),
    more: Object.fromEntries(shown.filter(([key]) => !mainOptions.includes(key))),
    values,
    bots,
    range: [fewest, most],
    notes: (players) => def.setupNotes?.(withBots(def, values, bots) as never, players) ?? [],
  };
}
