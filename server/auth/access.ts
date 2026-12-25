/**
 * Teachers sign in through Cloudflare Access, which stands in front of `/auth/teacher` and adds a signed token
 * saying who got through. The token is checked here as well, so a mistake in Access's settings, or a request
 * that goes around it, doesn't let anyone in.
 */
import { createRemoteJWKSet, errors, jwtVerify, type JWTVerifyGetKey } from "jose";
import { sha256Hex } from "./secrets";
import type { IdentityProvider } from "./provider";

export const ACCESS_HEADER = "cf-access-jwt-assertion";

export interface AccessSettings {
  /** Such as `https://your-team.cloudflareaccess.com`. */
  teamDomain: string;
  /** The application's "AUD tag". */
  audience: string;
  /** The only people who can be teachers. */
  allowedEmails: string[];
  /** For tests. Otherwise Access's public keys are fetched from the team domain. */
  keys?: JWTVerifyGetKey;
}

/** The token itself is bad, as opposed to us being unable to check it. */
const REFUSED = [
  errors.JWTExpired,
  errors.JWTClaimValidationFailed,
  errors.JWTInvalid,
  errors.JWSInvalid,
  errors.JWSSignatureVerificationFailed,
  errors.JOSEAlgNotAllowed,
  errors.JOSENotSupported,
  errors.JWKSNoMatchingKey,
  errors.JWKSMultipleMatchingKeys,
];

/**
 * A person is remembered by a hash of their email address, so the address isn't in the database. Access has an
 * id of its own, but it changes if someone is removed and added again, which would lose their workspace.
 */
const subjectOf = (email: string) => sha256Hex(`teacher:${email.trim().toLowerCase()}`);

export function accessProvider(settings: AccessSettings): IdentityProvider {
  const { origin } = new URL(settings.teamDomain);
  const keys = settings.keys ?? createRemoteJWKSet(new URL("/cdn-cgi/access/certs", origin));
  const allowed = Promise.all(settings.allowedEmails.filter((e) => e.trim()).map(subjectOf));
  const stillAllowed = async (subject: string) => (await allowed).includes(subject);

  return {
    id: "access",
    stillAllowed,
    signOutUrl: `${origin}/cdn-cgi/access/logout`,
    async identify(request) {
      const token = request.headers.get(ACCESS_HEADER);
      if (!token) return null;
      try {
        const { payload } = await jwtVerify(token, keys, {
          issuer: origin,
          audience: settings.audience,
          algorithms: ["RS256"],
          requiredClaims: ["exp", "email"],
        });
        if (typeof payload.email !== "string") return null;
        const subject = await subjectOf(payload.email);
        return (await stillAllowed(subject)) ? subject : null;
      } catch (e) {
        if (REFUSED.some((kind) => e instanceof kind)) return null;
        throw e;
      }
    },
  };
}
