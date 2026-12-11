import "server-only";
import { ObjectId, type Db } from "mongodb";
import { pricingTierFromFacts, type PricingAccountFacts, type PricingTier } from "@/lib/pricing";
import { getDb } from "@/lib/mongodb";
import { GYM_ID } from "@/server/identity";

/**
 * Better Auth owns the `user` document, and `student` is declared as an optional sign-up field in
 * `src/lib/auth.ts`, so it is written once when the account is created and never exposed to the
 * profile form. That is what makes the classification trustworthy: only registration can set it.
 */
type PricingUserFlags = {
  _id: ObjectId | string;
  student?: unknown;
};

/** The auth collection keys some deployments by ObjectId and others by string. */
function authUserIdFilter(userId: string): ObjectId | string {
  return /^[a-f\d]{24}$/i.test(userId) ? new ObjectId(userId) : userId;
}

/**
 * Resolves the tier for a signed-in actor, or for nobody. Anonymous visitors get list prices, and the
 * caller explains the registration discount instead of implying the visitor already qualifies.
 */
export async function getPricingTierForActor(
  actor: { userId: string } | null,
): Promise<PricingTier> {
  if (!actor) return "standard";
  return resolvePricingTier(await getDb(), actor.userId);
}

/** Reads only the sign-up declaration, for callers that already hold the subscription history. */
export async function readStudentFlag(db: Db, userId: string): Promise<boolean | undefined> {
  try {
    const user = await db
      .collection<PricingUserFlags>("user")
      .findOne({ _id: authUserIdFilter(userId) }, { projection: { student: 1 } });
    return typeof user?.student === "boolean" ? user.student : undefined;
  } catch {
    // Fails to list price: an unreadable flag must never buy a discount at the till.
    return undefined;
  }
}

/** Reads the two server-side facts the tier is derived from. Never trusts a submitted percentage. */
export async function getPricingAccountFacts(db: Db, userId: string): Promise<PricingAccountFacts> {
  const [user, paidMembership] = await Promise.all([
    db
      .collection<PricingUserFlags>("user")
      .findOne({ _id: authUserIdFilter(userId) }, { projection: { student: 1 } }),
    db
      .collection("subscriptions")
      .findOne({ gymId: GYM_ID, memberUserId: userId, activatedAt: { $ne: null } }, { projection: { _id: 1 } }),
  ]);
  return {
    // Anything other than a real boolean means the account was never asked, which must not buy a
    // discount.
    student: typeof user?.student === "boolean" ? user.student : undefined,
    hasActivatedSubscription: paidMembership !== null,
  };
}

/**
 * Resolves the tier for one account. `null` means nobody is signed in, and the caller shows list
 * prices with the registration discount explained rather than implied.
 */
export async function resolvePricingTier(
  db: Db,
  userId: string | null | undefined,
): Promise<PricingTier> {
  if (!userId) return "standard";
  try {
    return pricingTierFromFacts(await getPricingAccountFacts(db, userId));
  } catch {
    // Pricing is a display convenience on public pages; a read failure must not take the page down
    // or reveal a price the checkout would not honour. List prices are always safe to show.
    return "standard";
  }
}
