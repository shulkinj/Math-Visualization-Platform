import type { Setting } from "./predict";
import { EPS, relation, transform } from "./transform";

export type ClaimId = "multiply-bigger" | "add-negative" | "multiply-zero" | "divide-never";

/** A claim of the form "whenever <hypothesis>, <conclusion>". All of these are false. */
export interface Claim {
  id: ClaimId;
  text: string;
  hypothesis: (s: Setting) => boolean;
  conclusion: (s: Setting) => boolean;
}

const before = (s: Setting) => relation(s.a, s.b);
const after = ({ a, b, op, k }: Setting) => {
  const x = transform(op, k, a);
  const y = transform(op, k, b);
  return x === undefined || y === undefined ? undefined : relation(x, y);
};
const differ = (s: Setting) => before(s) !== "=";
const isZero = (k: number) => Math.abs(k) < EPS;

export const CLAIMS: readonly Claim[] = [
  {
    id: "multiply-bigger",
    text: "Multiplying a number always makes it bigger.",
    hypothesis: (s) => s.op === "multiply",
    conclusion: (s) => relation(s.k * s.a, s.a) === ">" && relation(s.k * s.b, s.b) === ">",
  },
  {
    id: "add-negative",
    text: "Adding a negative number reverses the order.",
    hypothesis: (s) => s.op === "add" && s.k < 0 && !isZero(s.k) && differ(s),
    conclusion: (s) => after(s) !== before(s),
  },
  {
    id: "multiply-zero",
    text: "Multiplying by 0 keeps the order.",
    hypothesis: (s) => s.op === "multiply" && isZero(s.k) && differ(s),
    conclusion: (s) => after(s) === before(s),
  },
  {
    id: "divide-never",
    text: "Dividing by a number never reverses the order.",
    hypothesis: (s) => s.op === "divide" && !isZero(s.k) && differ(s),
    conclusion: (s) => after(s) === before(s),
  },
];

export const claimById = (id: ClaimId): Claim => CLAIMS.find((c) => c.id === id)!;

/** True when the setting is one the claim is about, and the claim gets it wrong. */
export const isCounterexample = (claim: Claim, s: Setting) => claim.hypothesis(s) && !claim.conclusion(s);
