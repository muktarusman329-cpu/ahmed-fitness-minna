import "server-only";
import { createHmac } from "node:crypto";
import { ensureDatabaseIndexGroup } from "@/lib/database-initialization";
import { getDb } from "@/lib/mongodb";
import { GYM_ID } from "@/server/identity";

type SharedRateLimitBucket = {
  _id: string;
  count: number;
  windowStartedAt: Date;
  expiresAt: Date;
};

function isDuplicateKey(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === 11000;
}

export async function checkSharedRateLimit(
  scope: string,
  subject: string,
  limit: number,
  windowMs: number,
): Promise<{ allowed: boolean; retryAfterSeconds: number }> {
  if (
    !scope ||
    !subject ||
    !Number.isSafeInteger(limit) ||
    limit < 1 ||
    !Number.isSafeInteger(windowMs) ||
    windowMs < 1
  ) {
    throw new RangeError("A valid rate-limit scope, subject, limit and window are required.");
  }

  const db = await getDb();
  await ensureDatabaseIndexGroup(db, "shared-rate-limits");

  const configuredSecret = process.env.BETTER_AUTH_SECRET;
  if (process.env.NODE_ENV === "production" && !configuredSecret) {
    throw new Error("BETTER_AUTH_SECRET is required for shared rate limiting in production.");
  }
  const secret = configuredSecret ?? "local-development-rate-limit-key";
  const id = createHmac("sha256", secret)
    .update(`${GYM_ID}\0${scope}\0${subject}`)
    .digest("hex");
  const buckets = db.collection<SharedRateLimitBucket>("sharedRateLimits");
  const activeWindow = {
    $gt: ["$windowStartedAt", { $subtract: ["$$NOW", windowMs] }],
  };
  const update = [
    {
      $set: {
        count: {
          $cond: [
            activeWindow,
            { $min: [{ $add: [{ $ifNull: ["$count", 0] }, 1] }, limit + 1] },
            1,
          ],
        },
        windowStartedAt: { $cond: [activeWindow, "$windowStartedAt", "$$NOW"] },
        expiresAt: { $add: ["$$NOW", Math.max(windowMs * 2, 60_000)] },
      },
    },
  ];

  let bucket: SharedRateLimitBucket | null;
  try {
    bucket = await buckets.findOneAndUpdate(
      { _id: id },
      update,
      { upsert: true, returnDocument: "after" },
    );
  } catch (error) {
    if (!isDuplicateKey(error)) throw error;
    bucket = await buckets.findOneAndUpdate(
      { _id: id },
      update,
      { returnDocument: "after" },
    );
  }

  if (!bucket) throw new Error("The shared rate-limit counter could not be updated.");

  const retryAfterSeconds = Math.max(
    1,
    Math.ceil((windowMs - (Date.now() - bucket.windowStartedAt.getTime())) / 1000),
  );
  return {
    allowed: bucket.count <= limit,
    retryAfterSeconds: bucket.count <= limit ? 0 : retryAfterSeconds,
  };
}
