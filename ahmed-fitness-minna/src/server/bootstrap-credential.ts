import "server-only";
import { randomBytes, randomInt } from "node:crypto";
import { getPasswordValidationError } from "@/lib/password-policy";

const SYMBOLS = "!?-_~";
const MAX_ATTEMPTS = 12;

/**
 * Owner-provisioned accounts need an initial credential that the invitee never
 * sees and replaces at activation, but it is submitted through the same sign-up
 * endpoint a person uses for themselves — so it must satisfy the same policy.
 * A bare base64url string does not: its alphabet is letters, digits, `-` and `_`,
 * and roughly one random value in eight contains neither symbol, which the
 * policy reads as a missing special character. That made staff invitations fail
 * intermittently with the generic delivery error while looking healthy on every
 * retry.
 *
 * The candidate is checked against the live policy instead of a copy of its
 * rules, so tightening the password requirements cannot silently break
 * provisioning again.
 */
export function createBootstrapPassword(): string {
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
    const candidate =
      randomBytes(36).toString("base64url") + SYMBOLS[randomInt(SYMBOLS.length)];
    if (!getPasswordValidationError(candidate)) return candidate;
  }
  throw new Error(
    "Could not generate an initial credential that meets the password policy.",
  );
}
