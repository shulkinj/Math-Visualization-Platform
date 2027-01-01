import type { Slip } from "../../core/constructions";

/** What can be wrong with one step of a construction, in words a student chooses from. */
export const FLAWS = {
  "by-eye": { name: "Placed by eye", about: "The point went where it looked right. Nothing makes it exact." },
  "changed-width": { name: "Wrong compass width", about: "The compass is open to the wrong length." },
  "wrong-center": { name: "Wrong center", about: "The needle is on the wrong point." },
  "wrong-crossing": { name: "Wrong crossing", about: "The point is at an exact crossing, but not the one needed." },
} as const satisfies Record<Slip, { name: string; about: string }>;
export const FLAW_NAMES = Object.fromEntries(Object.entries(FLAWS).map(([k, f]) => [k, f.name])) as Record<
  Slip,
  string
>;
export const ALL_FLAWS = Object.keys(FLAWS) as Slip[];

/** The two things that can go wrong with a circle, and the two that can go wrong with a point. */
export const LIKE: Record<Slip, Slip> = {
  "by-eye": "wrong-crossing",
  "wrong-crossing": "by-eye",
  "changed-width": "wrong-center",
  "wrong-center": "changed-width",
};

/** Why a kind isn't what went wrong, for a student who found the right step and chose it. */
export const NOT_THIS: Record<Slip, string> = {
  "by-eye": "Nothing in this step was placed by eye.",
  "changed-width": "The compass width isn't what's wrong in this step.",
  "wrong-center": "The center isn't what's wrong in this step.",
  "wrong-crossing": "Which crossing was used isn't what's wrong in this step.",
};
