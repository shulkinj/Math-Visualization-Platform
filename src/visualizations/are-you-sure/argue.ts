import { claimOf, show, verdictFrom, type Claim, type Verdict } from "./claims";
import type { FlawKind } from "./flaws";

/** One line of a classmate's argument about a claim. */
export type ArgueLine =
  /** Tried a number, and decided whether the claim holds for it. */
  | { tried: number; ok: boolean }
  /** Gave a reason for every number at once. */
  | { reason: "claim" | "unfit"; so: "always" | "never" }
  /** Decided. */
  | { so: Verdict };

export const isTry = (l: ArgueLine): l is { tried: number; ok: boolean } => "tried" in l;
const isReason = (l: ArgueLine): l is { reason: "claim" | "unfit"; so: "always" | "never" } => "reason" in l;

/** What each line says. */
export function lineSays(claim: Claim, line: ArgueLine): string {
  if (isTry(line)) return `I'll try ${show(line.tried)}. ${claim.tells(line.tried, line.ok)}`;
  if (isReason(line)) {
    const end = line.so === "always" ? "it works for every number" : "it doesn't work for any number";
    if (line.reason === "unfit") return `${claim.unfit} So ${end}.`;
    return line.so === "always"
      ? "It works for all the other numbers too, because the claim is always true."
      : "It doesn't work for any other number either, because the claim is never true.";
  }
  return `So the claim is ${line.so} true.`;
}

/** What's wrong with each line, given that the ones before it are granted. Null for a line that follows. */
export function faults(claim: Claim, lines: readonly ArgueLine[]): (FlawKind | null)[] {
  return lines.map((line, i) => {
    if (isTry(line)) return line.ok === claim.holds(line.tried) ? null : "miscalculated";
    if (isReason(line)) return line.reason === "claim" ? "circular" : "unfit";
    const before = lines.slice(0, i);
    const tries = before.filter(isTry);
    if (line.so === "sometimes") return tries.some((t) => t.ok) && tries.some((t) => !t.ok) ? null : "examples";
    if (before.some((l) => isReason(l) && l.so === line.so)) return null;
    return line.so === "never" && tries.length === 1 && !tries[0].ok ? "one-counter" : "examples";
  });
}

/** Whether a claim is always, sometimes or never true, from all the numbers it offers. */
export const truthOf = (claim: Claim): Verdict => verdictFrom(claim, claim.pool);

/** Reads untrusted lines, or null if they aren't a short argument about this claim. */
export function readLines(raw: unknown, claimId: string): ArgueLine[] | null {
  const claim = claimOf(claimId);
  if (!claim || !Array.isArray(raw) || raw.length < 2 || raw.length > 6) return null;
  const lines = raw.map((x: unknown): ArgueLine | null => {
    const { tried, ok, reason, so } = (x ?? {}) as Record<string, unknown>;
    if (tried !== undefined)
      return claim.pool.includes(tried as number) && typeof ok === "boolean" ? { tried: tried as number, ok } : null;
    if (so !== "always" && so !== "sometimes" && so !== "never") return null;
    if (reason === undefined) return { so };
    return (reason === "claim" || reason === "unfit") && so !== "sometimes" ? { reason, so } : null;
  });
  return lines.includes(null) ? null : (lines as ArgueLine[]);
}
