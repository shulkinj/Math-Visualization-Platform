import { pick, streamFor } from "./prng";

/** No I, L, O, 0 or 1: they're easy to mix up when reading a code aloud. */
export const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

/**
 * The 4-character code students show when they finish. The same seed always gives the same code.
 * NOT SECURITY: the site is static, so anyone who reads the source can work it out.
 */
export function completionCode(seed: number): string {
  const rand = streamFor("completion-code", seed);
  return Array.from({ length: 4 }, () => pick(rand, [...CODE_ALPHABET])).join("");
}
