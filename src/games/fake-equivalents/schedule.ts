/** Spice: which twists are on in which round. Everything else asks this list, so nothing can turn up early. */

/** In the order they're explained when several arrive in the same round. */
export const MECHANICS = ["truths", "matchPoint", "constraints", "wagers"] as const;
export type MechanicId = (typeof MECHANICS)[number];

export const SPICES = ["none", "mild", "medium", "hot", "custom"] as const;
export type Spice = (typeof SPICES)[number];
export type TruthsPlacement = "off" | "twist" | "finale" | "mode";

export interface SpiceConfig {
  rounds: number;
  spice: Spice;
  // The rest matter only when spice is "custom".
  matchPoint: boolean;
  matchPointStart: number;
  constraints: boolean;
  constraintsStart: number;
  wagers: boolean;
  /** "final", or a round number. */
  wagersStart: string;
  truthsPlacement: TruthsPlacement;
  twistRound: number;
}

export interface RoundPlan {
  /** Counts from 1. */
  index: number;
  kind: "fake" | "truths";
  mechanics: { matchPoint: boolean; constraints: boolean; wagers: boolean };
  multiplier: 1 | 2;
  /** Twists that appear for the first time. */
  intros: MechanicId[];
}

/** The fewest rounds in which a preset has room to add its twists one at a time. */
const NEEDS: Partial<Record<Spice, number>> = { medium: 4, hot: 6 };

export const spiceNeeds = (spice: Spice, rounds: number): number | null => {
  const least = NEEDS[spice];
  return least !== undefined && rounds < least ? least : null;
};

/** The preset that will really be played: too few rounds means the next milder one. */
export function effectiveSpice(spice: Spice, rounds: number): Spice {
  if (!spiceNeeds(spice, rounds)) return spice;
  return effectiveSpice(spice === "hot" ? "medium" : "mild", rounds);
}

/** The first round of each twist. Infinity means never. Truths rounds are listed one by one. */
function startsOf(c: SpiceConfig) {
  const R = c.rounds;
  const never = { matchPoint: Infinity, constraints: Infinity, wagers: Infinity, truths: [] as number[] };
  const spice = effectiveSpice(c.spice, R);
  if (spice === "none") return never;
  if (spice !== "custom") {
    const m = Math.max(2, Math.ceil(R / 2));
    const more = spice !== "mild";
    return { matchPoint: m, constraints: more ? m + 1 : Infinity, wagers: R, truths: spice === "hot" ? [R - 1] : [] };
  }
  const every = Array.from({ length: R }, (_, i) => i + 1);
  const { truthsPlacement: place } = c;
  const finale = place === "finale" && R > 1;
  const wagers = c.wagers ? (c.wagersStart === "final" ? R : Number(c.wagersStart)) : Infinity;
  return {
    matchPoint: c.matchPoint ? c.matchPointStart : Infinity,
    constraints: c.constraints ? c.constraintsStart : Infinity,
    // A finale is always played for chips.
    wagers: finale ? Math.min(wagers, R) : wagers,
    truths: place === "mode" ? every : finale ? [R] : place === "twist" ? [c.twistRound] : [],
  };
}

export function buildSchedule(config: SpiceConfig): RoundPlan[] {
  const starts = startsOf(config);
  const met = new Set<MechanicId>();
  return Array.from({ length: config.rounds }, (_, i): RoundPlan => {
    const index = i + 1;
    // New players always get one round with nothing extra to think about.
    const on = (from: number) => index >= Math.max(2, from);
    const kind = starts.truths.includes(index) ? "truths" : "fake";
    const mechanics = {
      matchPoint: kind === "fake" && on(starts.matchPoint),
      constraints: on(starts.constraints),
      wagers: on(starts.wagers),
    };
    const active = MECHANICS.filter((m) => (m === "truths" ? kind === "truths" : mechanics[m]));
    const intros = active.filter((m) => !met.has(m));
    intros.forEach((m) => met.add(m));
    return { index, kind, mechanics, multiplier: index === config.rounds ? 2 : 1, intros };
  });
}

export const activeIn = (p: RoundPlan): MechanicId[] =>
  MECHANICS.filter((m) => (m === "truths" ? p.kind === "truths" : p.mechanics[m]));

// ---------- For the setup screen ----------

const CHIP: Record<MechanicId, string> = {
  truths: "Two Truths",
  matchPoint: "Match-Point",
  constraints: "Cards",
  wagers: "Wagers",
};

/** One step for each round, with what's new in it marked. */
export function timelineOf(config: SpiceConfig) {
  if (config.spice === "none") return [];
  return buildSchedule(config).map((p) => {
    const active = activeIn(p);
    return {
      label: p.index === config.rounds ? `R${p.index} Final` : `R${p.index}`,
      chips: [
        ...(active.length ? [] : [{ text: "plain" }]),
        ...active.map((m) => ({ text: CHIP[m], ...(p.intros.includes(m) && { fresh: true }) })),
        ...(p.multiplier > 1 ? [{ text: "×2" }] : []),
      ],
    };
  });
}

/** What the teacher should know about these choices. Advice only: nothing here stops a game. */
export function spiceNotes(c: SpiceConfig): string[] {
  const name = (s: Spice) => s[0].toUpperCase() + s.slice(1);
  if (c.spice === "none") return [];
  const plays = effectiveSpice(c.spice, c.rounds);
  if (plays !== c.spice)
    return [
      `${name(c.spice)} needs at least ${spiceNeeds(c.spice, c.rounds)} rounds, so this game plays ${name(plays)}.`,
    ];
  if (c.spice !== "custom") return [];
  const out: string[] = [];
  const early = c.constraints && c.constraintsStart < 3;
  if (early) out.push("Constraint Cards start before round 3. New players need a couple of plain rounds first.");
  const late = [
    ...(c.matchPoint && c.matchPointStart > c.rounds ? ["Match-Point"] : []),
    ...(c.constraints && c.constraintsStart > c.rounds ? ["Constraint Cards"] : []),
    ...(c.wagers && c.truthsPlacement !== "finale" && Number(c.wagersStart) > c.rounds ? ["Wagers"] : []),
    ...(c.truthsPlacement === "twist" && c.twistRound > c.rounds ? ["Two Truths"] : []),
  ];
  if (late.length) out.push(`Set to start after the last round, so they won't appear: ${late.join(", ")}.`);
  if (c.matchPoint && c.truthsPlacement === "mode")
    out.push("Match-Point needs fakes, so it won't appear when every round is Two Truths and a Lie.");
  if (c.rounds === 1 && c.truthsPlacement !== "mode")
    out.push("Twists start in round 2, so one round is a plain game.");
  return out;
}
