import "server-only";
import { createHmac } from "node:crypto";
import { EMAIL_VERIFICATION_TTL_SECONDS } from "@/lib/auth-config";
import { ensureDatabaseIndexGroup } from "@/lib/database-initialization";
import { getDb } from "@/lib/mongodb";
import { GYM_ID } from "@/server/identity";

type ConsumedLinkRecord = {
  _id: string;
  consumedAt: Date;
  expiresAt: Date;
};

/**
 * Better Auth verification links are stateless HS256 JWTs: presenting the same
 * token twice looks like two independent successes. Claiming a keyed digest of
 * the token on first presentation turns the link into a single-use credential
 * without touching the library's signing.
 *
 * The token itself is never written down, so this collection cannot be traded
 * for usable links.
 */
function linkSecret(): string {
  const configured = process.env.BETTER_AUTH_SECRET;
  if (!configured) {
    if (process.env.NODE_ENV === "production") {
      throw new Error(
        "BETTER_AUTH_SECRET is required to track email verification links in production.",
      );
    }
    return "local-development-verification-link-key";
  }
  return configured;
}

function linkId(token: string): string {
  return createHmac("sha256", linkSecret())
    .update(`${GYM_ID}\0email-verification-link\0${token}`)
    .digest("hex");
}

function isDuplicateKey(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === 11000;
}

/**
 * Returns true when this call is the first to present the token. A false result
 * is the only safe reading of a replay: the sender cannot tell whether the link
 * verified an account or merely failed, so the caller must refuse it.
 */
export async function claimEmailVerificationLink(token: string): Promise<boolean> {
  const db = await getDb();
  await ensureDatabaseIndexGroup(db, "email-verification-links");
  const now = new Date();
  try {
    await db.collection<ConsumedLinkRecord>("emailVerificationLinks").insertOne({
      _id: linkId(token),
      consumedAt: now,
      // Outlives the token so a replay can never outrun the record.
      expiresAt: new Date(now.getTime() + (EMAIL_VERIFICATION_TTL_SECONDS + 300) * 1000),
    });
    return true;
  } catch (error) {
    if (isDuplicateKey(error)) return false;
    throw error;
  }
}
