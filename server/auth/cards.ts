import { newCardCode, readCardCode } from "../../src/core/cardCode";
import { object, readBody, text } from "../shape";
import type { IdentityProvider } from "./provider";
import { hex } from "./secrets";

export interface CardProvider extends IdentityProvider {
  /** What's stored for a code. It can't be turned back into the code. */
  subjectOf(code: string): Promise<string>;
  /** New codes, each with what to store for it. */
  make(count: number): Promise<{ code: string; subject: string }[]>;
}

/**
 * Class cards. Codes are kept only as hashes made with a secret that isn't in the database, so a copy of the database
 * doesn't help anyone make a card. Changing the secret makes every card stop working.
 */
export function cardProvider(secret: string): CardProvider {
  if (secret.length < 32) throw new Error("CARD_KEY must have at least 32 characters");
  const bytes = new TextEncoder();
  const key = crypto.subtle.importKey("raw", bytes.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const subjectOf = async (code: string) =>
    hex(new Uint8Array(await crypto.subtle.sign("HMAC", await key, bytes.encode(`card:${code}`))));

  return {
    id: "card",
    subjectOf,
    make: (count) =>
      Promise.all(
        Array.from({ length: count }, async () => {
          const code = newCardCode();
          return { code, subject: await subjectOf(code) };
        }),
      ),
    async identify(request) {
      const { code } = await readBody(request, object({ code: text(40) }));
      const plain = readCardCode(code);
      return plain && subjectOf(plain);
    },
    // Replacing a card or removing a student deletes the identity, and a session needs one: see findSession.
    stillAllowed: async () => true,
  };
}
