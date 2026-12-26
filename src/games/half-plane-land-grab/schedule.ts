/** What each round allows. Everything else asks this list, so nothing can turn up early. */

/** In the order they're explained when several arrive in the same round. */
export const MECHANICS = ["basics", "dashed", "slopes", "zones", "wedge"] as const;
export type MechanicId = (typeof MECHANICS)[number];

export const SPICES = ["none", "mild", "hot", "custom"] as const;
export type Spice = (typeof SPICES)[number];

export interface ScheduleConfig {
  rounds: number;
  ramp: boolean;
  spice: Spice;
  // The rest matter only when spice is "custom".
  zones: boolean;
  zonesStart: number;
  bands: boolean;
  wedge: boolean;
  wedgeStart: number;
}

export interface RoundPlan {
  /** Counts from 1. */
  index: number;
  slopes: "basic" | "full";
  /** May a fence leave its boundary out? */
  dashed: boolean;
  /** `half` zones are one inequality. `band` ones may be two. */
  zones: false | "half" | "band";
  /** May a claim use two fences? */
  wedge: boolean;
  /** Explained before this round. */
  intros: MechanicId[];
}

/** Zones start halfway, but never before the ramp has finished. */
export const zonesFrom = (rounds: number) => Math.max(3, Math.ceil(rounds / 2));
/** The fewest rounds in which a preset has room for everything it adds. */
const NEEDS: Partial<Record<Spice, number>> = { mild: 3, hot: 5 };

export const spiceNeeds = (spice: Spice, rounds: number): number | null => {
  const least = NEEDS[spice];
  return least !== undefined && rounds < least ? least : null;
};

/** The preset that will really be played: too few rounds means the next milder one. */
export function effectiveSpice(spice: Spice, rounds: number): Spice {
  if (spiceNeeds(spice, rounds) === null) return spice;
  return effectiveSpice(spice === "hot" ? "mild" : "none", rounds);
}

function startsOf(c: ScheduleConfig) {
  const spice = effectiveSpice(c.spice, c.rounds);
  const e = zonesFrom(c.rounds);
  if (spice === "custom")
    return {
      zones: c.zones ? c.zonesStart : Infinity,
      wedge: c.wedge ? c.wedgeStart : Infinity,
      bands: c.zones && c.bands,
    };
  return {
    zones: spice === "none" ? Infinity : e,
    wedge: spice === "hot" ? e + 2 : Infinity,
    bands: spice === "hot",
  };
}

export function buildSchedule(config: ScheduleConfig): RoundPlan[] {
  const starts = startsOf(config);
  return Array.from({ length: config.rounds }, (_, i): RoundPlan => {
    const index = i + 1;
    const first: Record<MechanicId, number> = {
      basics: 1,
      dashed: config.ramp ? 2 : 0,
      slopes: config.ramp ? 3 : 0,
      // Round 1 never has an event or a second fence to think about.
      zones: Math.max(2, starts.zones),
      wedge: Math.max(2, starts.wedge),
    };
    return {
      index,
      slopes: index >= first.slopes ? "full" : "basic",
      dashed: index >= first.dashed,
      zones: index < first.zones ? false : starts.bands && index > first.zones ? "band" : "half",
      wedge: index >= first.wedge,
      intros: MECHANICS.filter((m) => first[m] === index),
    };
  });
}

// ---------- For the setup screen ----------

const CHIP: Record<MechanicId, string> = {
  basics: "basic",
  dashed: "dashed",
  slopes: "full slopes",
  zones: "zones",
  wedge: "wedge",
};

/** One step for each round, with what's new in it marked. */
export function timelineOf(config: ScheduleConfig) {
  return buildSchedule(config).map((p) => {
    const on: MechanicId[] = [
      ...(p.slopes === "basic" ? (["basics"] as const) : []),
      ...(p.dashed ? (["dashed"] as const) : []),
      ...(p.slopes === "full" ? (["slopes"] as const) : []),
      ...(p.zones ? (["zones"] as const) : []),
      ...(p.wedge ? (["wedge"] as const) : []),
    ];
    return {
      label: `R${p.index}`,
      chips: on.map((m) => ({
        text: CHIP[m],
        ...(m !== "basics" && p.intros.includes(m) && { fresh: true }),
      })),
    };
  });
}

/** What the teacher should know about these choices. Advice only: nothing here stops a game. */
export function spiceNotes(c: ScheduleConfig): string[] {
  const name = (s: Spice) => s[0].toUpperCase() + s.slice(1);
  const plays = effectiveSpice(c.spice, c.rounds);
  if (plays !== c.spice)
    return [
      `${name(c.spice)} needs at least ${spiceNeeds(c.spice, c.rounds)} rounds, so this game plays ${name(plays)}.`,
    ];
  if (c.spice !== "custom") return [];
  const late = [
    ...(c.zones && c.zonesStart > c.rounds ? ["Zones"] : []),
    ...(c.wedge && c.wedgeStart > c.rounds ? ["Wedges"] : []),
  ];
  const early = c.ramp && ((c.zones && c.zonesStart < 3) || (c.wedge && c.wedgeStart < 3));
  return [
    ...(late.length ? [`Set to start after the last round, so they won't appear: ${late.join(", ")}.`] : []),
    ...(early ? ["Zones or wedges start before all the slopes do. New players may want a calmer beginning."] : []),
    ...(c.rounds === 1 && (c.zones || c.wedge) ? ["Zones and wedges start in round 2 at the earliest."] : []),
  ];
}
