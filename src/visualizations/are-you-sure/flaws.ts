/** What can be wrong with one step of an argument, in words a student chooses from. */
export const FLAWS = {
  examples: "Checks some numbers, and decides about all of them",
  "one-counter": "Says “never” after just one number that doesn't work",
  circular: "Uses the claim as its own reason",
  untrue: "Says something that isn't true",
  unfit: "Gives a true reason that doesn't explain it",
  miscalculated: "Gets the math wrong for that number",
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
