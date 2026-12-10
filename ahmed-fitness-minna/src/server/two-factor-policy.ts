import "server-only";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { ObjectId, type Db, type Document } from "mongodb";
import { getDb } from "@/lib/mongodb";
import { GYM_ID, type AuthRole } from "@/server/identity";

export type SecondFactorMethod = "totp" | "otp";

const PRIVILEGED_ROLES: readonly AuthRole[] = ["Owner", "Administrator"];

function signingSecret(): string {
  const configured = process.env.BETTER_AUTH_SECRET;
  if (configured) return configured;
  if (process.env.NODE_ENV === "production") {
    throw new Error("BETTER_AUTH_SECRET is required for two-factor policy checks in production.");
  }
  return "local-development-two-factor-key";
}

/**
 * Staff accounts are the keys to the gym's data, and a mailbox is not the same
 * class of possession as a phone in an authenticator app. Owner and
 * Administrator therefore keep authenticator-only second factors.
 */
export function canUseEmailOtp(role: AuthRole | null | undefined): boolean {
  return role !== undefined && role !== null && !PRIVILEGED_ROLES.includes(role);
}

/**
 * Six digits is a small enough space that an unsalted digest is readable as the
 * code itself, so the stored value is keyed with the app secret. The library
 * compares a fresh digest of the input, so the function stays deterministic.
 */
export async function hashEmailOtp(otp: string): Promise<string> {
  return createHmac("sha256", signingSecret())
    .update(`${GYM_ID}\0email-otp\0${otp}`)
    .digest("base64url");
}

function userIdFilter(userId: string): string | Document {
  return /^[a-f\d]{24}$/i.test(userId)
    ? ({ $in: [userId, new ObjectId(userId)] } as Document)
    : userId;
}

/**
 * `twoFactorEnabled` cannot distinguish the two second factors: the plugin sets
 * the flag for an authenticator enrolment and for an email-code enrolment, but
 * only the authenticator writes a `twoFactor` row. A role that must hold a real
 * authenticator needs the row, so the method is read from there.
 */
export async function resolveSecondFactorMethod(
  userId: string,
  twoFactorEnabled: boolean,
  db?: Db,
): Promise<SecondFactorMethod | null> {
  if (!twoFactorEnabled) return null;
  const database = db ?? (await getDb());
  const row = await database
    .collection("twoFactor")
    .findOne({ userId: userIdFilter(userId) } as Document, { projection: { verified: 1 } });
  if (row && row.verified !== false) return "totp";
  return "otp";
}

function readChallengeCookie(headers: Headers): string | null {
  const raw = headers.get("cookie");
  if (!raw) return null;
  for (const part of raw.split(";")) {
    const separator = part.indexOf("=");
    if (separator === -1) continue;
    // The name carries the configured cookie prefix, and gains a `__Secure-`
    // wrapper over HTTPS, so match on the suffix the plugin controls.
    if (!part.slice(0, separator).trim().endsWith(".two_factor")) continue;
    const value = part.slice(separator + 1).trim();
    if (!value) return null;
    try {
      return decodeURIComponent(value);
    } catch {
      return value;
    }
  }
  return null;
}

function verifyChallengeCookie(value: string): string | null {
  const separator = value.lastIndexOf(".");
  if (separator < 1) return null;
  const identifier = value.slice(0, separator);
  const signature = value.slice(separator + 1);
  if (signature.length !== 44 || !signature.endsWith("=")) return null;
  const expected = createHmac("sha256", signingSecret()).update(identifier).digest();
  const provided = Buffer.from(signature, "base64");
  if (provided.length !== expected.length || !timingSafeEqual(provided, expected)) return null;
  return identifier;
}

/**
 * A pending sign-in has no session, so the challenge cookie is the only way for
 * the route wrapper to learn which account is being asked to send a code.
 * Returns null whenever the cookie is absent, forged or unknown; Better Auth
 * performs the authoritative check on every request either way.
 */
export async function resolveTwoFactorChallengeUserId(
  headers: Headers,
): Promise<string | null> {
  const cookie = readChallengeCookie(headers);
  if (!cookie) return null;
  const identifier = verifyChallengeCookie(cookie);
  if (!identifier) return null;

  const database = await getDb();
  // `verification.storeIdentifier` keeps identifiers hashed at rest, and the
  // adapter derives the lookup key the same way.
  const storedIdentifier = createHash("sha256").update(identifier).digest("base64url");
  const record = await database
    .collection("verification")
    .findOne(
      { identifier: storedIdentifier },
      { projection: { value: 1, expiresAt: 1 } },
    );
  if (!record || typeof record.value !== "string") return null;
  if (record.expiresAt instanceof Date && record.expiresAt.getTime() <= Date.now()) return null;
  return record.value;
}
