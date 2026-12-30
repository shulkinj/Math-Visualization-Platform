/*
 * A proof as steps to put in order. Nothing here knows what a proof is about: an activity brings its own steps, and its
 * own list of facts. All the words are TexText: math goes between $…$.
 */

/** Something a proof may use without proving it there. */
export interface Fact {
  id: string;
  says: string;
}

export interface ProofStep {
  id: string;
  says: string;
  /** The earlier steps this one follows from. It's right anywhere after all of them. */
  needs: readonly string[];
  /** The known facts it uses. */
  uses?: readonly string[];
}

/** A step someone might wrongly put in place of a right one. */
export interface Flaw<K extends string = string> {
  id: string;
  /** The right step it stands in for. */
  insteadOf: string;
  says: string;
  /** What's wrong with it. */
  kind: K;
}

export interface Proof<K extends string = string> {
  id: string;
  /** What it proves: "Odd + odd is even". */
  goal: string;
  /** The facts it proves, once it's done. Leave it out if no other proof uses it. */
  proves?: string;
  steps: readonly ProofStep[];
  flaws: readonly Flaw<K>[];
}
