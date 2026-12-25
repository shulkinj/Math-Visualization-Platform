/** One way of proving who someone is. Class cards, Google and Clever will be others. */
export interface IdentityProvider {
  /** Kept in the database beside `subject`, so don't rename one in use. */
  id: string;
  /** A lasting id for whoever sent this request, or null to refuse them. Throws if it can't tell right now. */
  identify(request: Request): Promise<string | null>;
  /** Checked on every request, so removing someone ends their sessions too. */
  stillAllowed(subject: string): Promise<boolean>;
  /** Where to sign out of the login service itself. */
  signOutUrl?: string;
}
