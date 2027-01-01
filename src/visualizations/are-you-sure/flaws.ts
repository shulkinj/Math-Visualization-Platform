interface FlawWords {
  /** What to call it. */
  name: string;
  /** What that means, in a sentence. */
  about: string;
}

/** What can be wrong with one step of an argument, in words a student chooses from. */
export const FLAWS = {
  examples: { name: "Only examples", about: "It checks a few numbers, and that can't show it for every number." },
  "one-counter": { name: "Jumps to “never”", about: "It says “never” because of just one number." },
  circular: { name: "Goes in a circle", about: "It uses the claim to prove the claim." },
  untrue: { name: "Uses something false", about: "It uses something that isn't always true." },
  unfit: { name: "True, but not enough", about: "What it says is true, but it doesn't show this step." },
  skipped: { name: "Skips a step", about: "It needs something that no step has shown." },
  miscalculated: { name: "Gets the math wrong", about: "The numbers don't come out that way." },
} as const satisfies Record<string, FlawWords>;
export type FlawKind = keyof typeof FLAWS;
export const FLAW_NAMES = Object.fromEntries(Object.entries(FLAWS).map(([k, f]) => [k, f.name])) as Record<
  FlawKind,
  string
>;

/**
 * Other things that could fairly be said of each. They're never offered beside it, so only one choice is true, even
 * arguably. Deciding from one number is also deciding from examples, for instance.
 */
export const ARGUABLE: Record<FlawKind, readonly FlawKind[]> = {
  examples: ["unfit", "one-counter"],
  "one-counter": ["examples", "unfit"],
  circular: ["unfit", "skipped"],
  untrue: ["miscalculated"],
  unfit: ["untrue", "skipped"],
  skipped: ["unfit", "circular"],
  miscalculated: ["untrue"],
};
/** Those that can go wrong with claims about a number, with a dot proof, and with a proof about a figure. */
export const CLAIM_FLAWS: readonly FlawKind[] = ["examples", "one-counter", "circular", "unfit", "miscalculated"];
export const DOT_FLAWS: readonly FlawKind[] = ["examples", "circular", "untrue", "unfit", "skipped"];
export const GEO_FLAW_KINDS = DOT_FLAWS;

/** What a kind of mistake means. A proof about a figure measures drawings instead of trying numbers. */
export const aboutFlaw = (kind: FlawKind, figure = false): string =>
  figure && kind === "examples"
    ? "It measures a few drawings, and that can't show it for every drawing."
    : FLAWS[kind].about;

/** Why a kind isn't what went wrong, for a student who found the right step and chose it. */
export const NOT_THIS: Record<FlawKind, string> = {
  examples: "This step doesn't rely on a few examples.",
  "one-counter": "This step doesn't say “never” because of one number.",
  circular: "This step doesn't use the claim itself.",
  untrue: "What this step uses is true. So why isn't it right?",
  unfit: "What this step uses isn't true.",
  skipped: "Nothing is missing before this step. Look at what the step itself says.",
  miscalculated: "The math in this step is right.",
};
