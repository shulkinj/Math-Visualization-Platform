/** What a name may look like, in a game or as a nickname on a class account. The class server checks with it too. */
import { isClean } from "./wordFilter";

export const NAME_LENGTH = { min: 2, max: 16 } as const;

export type NameResult = { ok: true; name: string } | { ok: false; why: string };

/** A nickname a teacher approved, with what proves whose it is. See nicknamePass.ts. */
export interface NicknamePass {
  name: string;
  /** Random. Changes whenever a nickname is approved. */
  pass: string;
}

/** Capitals and accents typed another way don't make a different name. */
export const sameName = (a: string, b: string) =>
  a.normalize("NFKC").toLowerCase() === b.normalize("NFKC").toLowerCase();

/** Tidies a name someone typed, or says what's wrong with it. */
export function tidyName(raw: unknown): NameResult {
  if (typeof raw !== "string") return { ok: false, why: "Pick a name first." };
  const name = raw.normalize("NFKC").replace(/\s+/g, " ").trim();
  if (name.length < NAME_LENGTH.min || name.length > NAME_LENGTH.max)
    return { ok: false, why: `Names are ${NAME_LENGTH.min} to ${NAME_LENGTH.max} characters long.` };
  if (!/^[\p{L}\p{M}\p{N} .'&-]+$/u.test(name)) return { ok: false, why: "Use only letters, numbers, spaces and &." };
  if (!isClean(name)) return { ok: false, why: "Please choose a different name." };
  return { ok: true, name };
}
