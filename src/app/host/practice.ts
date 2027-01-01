import { resolveParams } from "../../core/params";
import type { ParamSchema } from "../../core/types";
import { isPractice, maxPodSize, type AnyGame, type BotLevel } from "../../multiplayer/game";

/**
 * "Practice with bots" for a game whose bots come from the platform (`meta.solo`). Games with an option called
 * `practice` bring their own, so they get nothing here.
 */
function botOptions(def: AnyGame, values: Record<string, unknown>): ParamSchema {
  const { solo, minPlayers } = def.meta;
  if (!solo) return {};
  if (solo.bots === 0)
    return { practice: { type: "boolean", label: "Try it yourself", default: false, hint: "Play without a class." } };
  return {
    practice: { type: "boolean", label: "Practice with bots", default: false, hint: "Try the game without a class." },
    bots: {
      type: "number",
      label: "Bots",
      default: solo.bots,
      min: Math.max(1, minPlayers - 1),
      max: maxPodSize(def, values) - 1,
      step: 1,
    },
    botLevel: {
      type: "select",
      label: "Bots' skill",
      default: "easy",
      options: ["easy", "medium", "hard"],
      optionLabels: {
        easy: "Easy: they mostly guess",
        medium: "Medium: they go for points",
        hard: "Hard: they think about everyone else, too",
      },
    },
  };
}

export interface Setup {
  /** The game's options that matter right now, and their values. */
  schema: ParamSchema;
  values: Record<string, unknown>;
  /** The platform's bot options, when it supplies the bots. */
  botSchema: ParamSchema;
  /** One person against bots, in this tab. */
  practicing: boolean;
  /** Bots the platform has to supply. 0 if the game brings its own. */
  bots: number;
  level: BotLevel;
}

/** What the setup page shows for the choices made so far. `joined` means students are here, so it's a class game. */
export function setupOf(def: AnyGame, chosen: Record<string, unknown> = {}, joined = false): Setup {
  const config = def.config as ParamSchema;
  const { solo } = def.meta;
  const plain = resolveParams(config, chosen) as Record<string, unknown>;
  const all = botOptions(def, plain);
  const bot = resolveParams(all, chosen) as Record<string, unknown>;
  const withPlatform = !!solo && !joined && bot.practice === true;

  let values = plain;
  let schema = config;
  if (withPlatform) {
    // Leave out choices that need a teacher, and start from what suits one person.
    const { config: starts = {}, leaveOut = {} } = solo;
    schema = Object.fromEntries(
      Object.entries(config).map(([key, o]) =>
        o.type === "select" ? [key, { ...o, options: o.options.filter((x) => !leaveOut[key]?.includes(x)) }] : [key, o],
      ),
    );
    values = resolveParams(schema, { ...starts, ...chosen }) as Record<string, unknown>;
  }
  return {
    schema: Object.fromEntries(Object.entries(schema).filter(([key]) => !def.hidesOption?.(key, values as never))),
    values,
    botSchema: joined ? {} : withPlatform ? all : solo ? { practice: all.practice } : {},
    practicing: withPlatform || (!joined && isPractice(config, plain)),
    bots: withPlatform ? ((bot.bots as number | undefined) ?? 0) : 0,
    level: withPlatform ? ((bot.botLevel as BotLevel | undefined) ?? "medium") : "medium",
  };
}
