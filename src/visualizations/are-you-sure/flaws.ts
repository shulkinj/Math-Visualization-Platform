/** What can be wrong with one step of an argument, in words a student chooses from. */
export const FLAWS = {
  examples: "It only checks a few numbers",
  "one-counter": "It says “never” because of just one number",
  circular: "It uses the claim to prove the claim",
  untrue: "It says something false",
  unfit: "It says something true, but that isn't the reason",
  miscalculated: "It gets the math wrong",
} as const;
export type FlawKind = keyof typeof FLAWS;

/**
 * Other things that could fairly be said of each. They're never offered beside it, so only one choice is true, even
 * arguably. Deciding from one number is also deciding from examples, for instance.
 */
export const ARGUABLE: Record<FlawKind, readonly FlawKind[]> = {
  examples: ["unfit", "one-counter"],
  "one-counter": ["examples", "unfit"],
  circular: ["unfit"],
  untrue: ["miscalculated"],
  unfit: ["untrue"],
  miscalculated: ["untrue"],
};
/** Those that can go wrong with claims about a number, and with a dot proof. */
export const CLAIM_FLAWS: readonly FlawKind[] = ["examples", "one-counter", "circular", "unfit", "miscalculated"];
export const DOT_FLAWS: readonly FlawKind[] = ["examples", "circular", "untrue", "unfit"];

/** The same kinds, in words for a proof about a figure. */
export const GEO_FLAWS = {
  examples: "It only measures a few drawings",
  circular: "It uses the claim to prove the claim",
  untrue: "It says something false",
  unfit: "It says something true, but that isn't the reason",
} as const satisfies Partial<Record<FlawKind, string>>;
export type GeoFlawKind = keyof typeof GEO_FLAWS;
export const GEO_FLAW_KINDS = Object.keys(GEO_FLAWS) as GeoFlawKind[];
