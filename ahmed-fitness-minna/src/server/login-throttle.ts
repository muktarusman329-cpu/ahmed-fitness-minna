import "server-only";
import { createHmac } from "node:crypto";
import type { Collection, Db } from "mongodb";
import { ensureDatabaseIndexGroup } from "@/lib/database-initialization";
import { getDb } from "@/lib/mongodb";
import { GYM_ID } from "@/server/identity";

/**
 * Account-based progressive backoff for password sign-in.
 *
 * IP throttling alone cannot stop distributed guessing against one account, and
 * a permanent lockout is both user-hostile and easy to weaponise. Failures are
 * counted per normalised email, the lock grows from 30 seconds to a hard cap of
 * 15 minutes, and a successful sign-in (or 24 hours without a failure) clears
 * the counter.
 */
export const LOGIN_FAILURE_THRESHOLD = 5;
export const LOGIN_MAX_BACKOFF_SECONDS = 15 * 60;
const LOGIN_RESET_AFTER_MS = 24 * 60 * 60 * 1000;
const THROTTLE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

type LoginThrottleRecord = {
  _id: string;
  gymId: string;
  failures: number;
  lockedUntil?: Date;
  windowStartedAt: Date;
  updatedAt: Date;
  expiresAt: Date;
};

export function normalizeLoginIdentifier(identifier: string): string {
  return identifier.trim().toLowerCase();
}

export function computeLoginBackoffSeconds(failures: number): number {
  if (!Number.isFinite(failures) || failures < LOGIN_FAILURE_THRESHOLD) return 0;
  const exponent = Math.min(Math.floor(failures) - LOGIN_FAILURE_THRESHOLD, 6);
  return Math.min(LOGIN_MAX_BACKOFF_SECONDS, 30 * 2 ** exponent);
}

function throttleSecret(): string {
  const configured = process.env.BETTER_AUTH_SECRET;
  if (process.env.NODE_ENV === "production" && !configured) {
    throw new Error("BETTER_AUTH_SECRET is required for login throttling in production.");
  }
  return configured ?? "local-development-login-throttle-key";
}

/**
 * Stores only an HMAC of the identifier so the throttle collection does not
 * become a plaintext list of email addresses at rest.
 */
export function loginIdentifierKey(identifier: string): string {
  return createHmac("sha256", throttleSecret())
    .update(`${GYM_ID}\0login-throttle\0${normalizeLoginIdentifier(identifier)}`)
    .digest("hex");
}

function collection(db: Db): Collection<LoginThrottleRecord> {
  return db.collection<LoginThrottleRecord>("loginThrottles");
}

async function throttleCollection(db?: Db): Promise<Collection<LoginThrottleRecord>> {
  const database = db ?? (await getDb());
  await ensureDatabaseIndexGroup(database, "identity");
  return collection(database);
}

function retryAfterSeconds(lockedUntil: Date | undefined, now: Date): number {
  if (!lockedUntil || !(lockedUntil instanceof Date)) return 0;
  return Math.max(0, Math.ceil((lockedUntil.getTime() - now.getTime()) / 1000));
}

export async function getLoginRetryAfterSeconds(
  identifier: string,
  db?: Db,
  now = new Date(),
): Promise<number> {
  const throttle = await throttleCollection(db);
  const record = await throttle.findOne({ _id: loginIdentifierKey(identifier) });
  return retryAfterSeconds(record?.lockedUntil, now);
}

export async function recordLoginFailure(
  identifier: string,
  db?: Db,
  now = new Date(),
): Promise<number> {
  const throttle = await throttleCollection(db);
  const cutoff = new Date(now.getTime() - LOGIN_RESET_AFTER_MS);
  const record = await throttle.findOneAndUpdate(
    { _id: loginIdentifierKey(identifier) },
    [
      {
        $set: {
          gymId: GYM_ID,
          failures: {
            $cond: [
              { $lt: [{ $ifNull: ["$updatedAt", new Date(0)] }, cutoff] },
              1,
              { $add: [{ $ifNull: ["$failures", 0] }, 1] },
            ],
          },
          windowStartedAt: { $ifNull: ["$windowStartedAt", now] },
          updatedAt: now,
          expiresAt: new Date(now.getTime() + THROTTLE_TTL_MS),
        },
      },
    ],
    { upsert: true, returnDocument: "after" },
  );

  if (!record) throw new Error("The login throttle state could not be updated.");
  const backoffSeconds = computeLoginBackoffSeconds(record.failures);
  if (backoffSeconds === 0) return 0;

  const lockedUntil = new Date(now.getTime() + backoffSeconds * 1000);
  await throttle.updateOne(
    { _id: record._id },
    { $set: { lockedUntil, updatedAt: now } },
  );
  return backoffSeconds;
}

export async function recordLoginSuccess(identifier: string, db?: Db): Promise<void> {
  const throttle = await throttleCollection(db);
  await throttle.deleteOne({ _id: loginIdentifierKey(identifier) });
}
