/**
 * What class mode's pages and its server say to each other. Types only, so the pages never import server code.
 */

/** Sent with every request that changes something. Other websites can't add it, which blocks forged requests. */
export const CLASS_HEADER = "x-class-mode";

export interface ClassSession {
  /** Null when nobody is signed in. */
  role: "teacher" | "student" | null;
  /** When this sign-in ends if nothing more is done, in milliseconds since 1970. */
  endsAt: number | null;
}

export interface Workspace {
  id: string;
  createdAt: number;
}

export interface SignedOut {
  /** Where to go next, to sign out of the login service too. */
  next: string | null;
}

export interface ClassError {
  error: "not-set-up" | "signed-out" | "not-allowed" | "not-found" | "bad-request" | "server";
}
