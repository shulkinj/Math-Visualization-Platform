/** What can be wrong with one step of an argument, in words a student chooses from. */
export const FLAWS = {
  tried: { name: "Only tries", about: "It tried some ways, and that can't show it for every way." },
  lucky: { name: "Counts on good luck", about: "It's about what could happen, not what must happen." },
  untrue: { name: "Uses something false", about: "It uses something that isn't true here, or isn't always true." },
  unfit: { name: "True, but not enough", about: "What it says is true, but it doesn't show this step." },
  skipped: { name: "Skips a step", about: "It needs something that no step has shown." },
  miscounted: { name: "Gets a number wrong", about: "The numbers don't come out that way." },
} as const satisfies Record<string, { name: string; about: string }>;
export type FlawKind = keyof typeof FLAWS;
export const FLAW_NAMES = Object.fromEntries(Object.entries(FLAWS).map(([k, f]) => [k, f.name])) as Record<
  FlawKind,
  string
>;
export const ALL_FLAWS = Object.keys(FLAWS) as FlawKind[];
/** Luck only comes into taking things without looking. */
export const WITHOUT_LUCK = ALL_FLAWS.filter((f) => f !== "lucky");

/** Other things that could fairly be said of each. They're never offered beside it, so only one choice is true. */
export const ARGUABLE: Record<FlawKind, readonly FlawKind[]> = {
  tried: ["unfit", "lucky"],
  lucky: ["unfit", "untrue", "tried"],
  untrue: ["miscounted", "unfit"],
  unfit: ["untrue", "skipped", "lucky"],
  skipped: ["unfit"],
  miscounted: ["untrue"],
};

/** Why a kind isn't what went wrong, for a student who found the right step and chose it. */
export const NOT_THIS: Record<FlawKind, string> = {
  tried: "This step doesn't rely on a few tries.",
  lucky: "This step doesn't count on good luck.",
  untrue: "What this step uses is true. So why isn't it right?",
  unfit: "What this step uses isn't true.",
  skipped: "Nothing is missing before this step. Look at what the step itself says.",
  miscounted: "The numbers in this step are right.",
};
