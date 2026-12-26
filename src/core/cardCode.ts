/** The code on a class card: 12 characters in groups of 4, with none that look alike (no 0, O, 1, I, L or U). */
export const CARD_ALPHABET = "23456789ABCDEFGHJKMNPQRSTVWXYZ";
const LENGTH = 12;

/** The plain code in what someone typed, or null if it can't be one. */
export function readCardCode(typed: string): string | null {
  const code = typed.toUpperCase().replace(/[\s\-–—.]/g, "");
  return code.length === LENGTH && [...code].every((c) => CARD_ALPHABET.includes(c)) ? code : null;
}

/** As printed: ABCD-EFGH-JKMN. */
export const showCardCode = (code: string) => code.match(/.{1,4}/g)!.join("-");

/** A new random code: about 59 bits, far too many to guess. */
export function newCardCode(): string {
  let code = "";
  while (code.length < LENGTH)
    for (const byte of crypto.getRandomValues(new Uint8Array(LENGTH)))
      // Bytes past the last whole multiple of 30 would make some characters likelier.
      if (byte < 240 && code.length < LENGTH) code += CARD_ALPHABET[byte % CARD_ALPHABET.length];
  return code;
}
