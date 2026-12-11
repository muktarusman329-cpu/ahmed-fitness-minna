import "server-only";
import { ObjectId, type Db, type Document } from "mongodb";
import {
  membershipPlanInputSchema,
  membershipPlanQuerySchema,
  paymentQuerySchema,
  subscriptionQuerySchema,
  type AccessRestrictions,
  type MembershipPlanInput,
} from "@/config/membership-schema";
import { ensureDatabaseIndexGroup } from "@/lib/database-initialization";
import { priceForTier, pricingTierFromFacts, type PricingTier } from "@/lib/pricing";
import { ensureMemberProfile } from "@/server/member-management";
import { readStudentFlag } from "@/server/pricing";
import { getDb } from "@/lib/mongodb";
import { hasPermission, type AuthActor } from "@/lib/authorization";
import {
  GYM_ID,
  type AuditAction,
  writeAuditEntry,
} from "@/server/identity";

export type MembershipPlanRecord = MembershipPlanInput & {
  _id: ObjectId;
  gymId: string;
  status: "draft" | "published" | "archived";
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
};

export type MembershipPlanSnapshot = {
  name: string;
  description: string;
  priceNaira: number;
  /**
   * What the plan cost before the registration discount, recorded so a receipt or an audit can show
   * the reduction was applied rather than the plan having been repriced. Absent on snapshots written
   * before discounts existed.
   */
  basePriceNaira?: number;
  pricingTier?: PricingTier;
  discountPercent?: number;
  duration: number;
  durationUnit: MembershipPlanInput["durationUnit"];
  benefits: string[];
  accessRestrictions: AccessRestrictions;
};

export type SubscriptionRecord = {
  _id: ObjectId;
  gymId: string;
  memberUserId: string;
  memberProfileId: ObjectId;
  planId: ObjectId;
  planSnapshot: MembershipPlanSnapshot;
  paymentReference: string;
  idempotencyKey: string;
  status: "pending" | "active" | "expired" | "suspended" | "cancelled" | "failed";
  amountKobo: number;
  currency: "NGN";
  startsAt: Date | null;
  expiresAt: Date | null;
  activatedAt?: Date;
  renewedFromSubscriptionId?: ObjectId;
  cancellationEffectiveAt?: Date;
  cancelledAt?: Date;
  suspendedFromStatus?: "active" | "cancelled";
  suspendedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
};

export type PaymentTransactionRecord = {
  _id: ObjectId;
  gymId: string;
  memberUserId: string;
  memberProfileId: ObjectId;
  subscriptionId: ObjectId;
  planId: ObjectId;
  reference: string;
  idempotencyKey: string;
  provider: "paystack";
  status: "pending" | "succeeded" | "failed";
  amountKobo: number;
  currency: "NGN";
  authorizationUrl?: string;
  providerTransactionId?: string;
  paidAt?: Date;
  verifiedAt?: Date;
  failureCode?: string;
  requiresReview?: boolean;
  lateSuccessDetectedAt?: Date;
  lateSuccessProviderTransactionId?: string;
  lateSuccessReferenceMatched?: boolean;
  initializationState?: "initializing" | "ready" | "unknown" | "rejected";
  initializationAttemptedAt?: Date;
  membershipStartsAt?: Date;
  membershipExpiresAt?: Date;
  membershipRenewedFromSubscriptionId?: ObjectId;
  createdAt: Date;
  updatedAt: Date;
};

type DirectorySubscriptionRow = {
  _id: ObjectId;
  memberUserId: string;
  memberProfileId: ObjectId;
  planSnapshot: MembershipPlanSnapshot;
  status: SubscriptionRecord["status"];
  amountKobo: number;
  currency: "NGN";
  startsAt: Date | null;
  expiresAt: Date | null;
  activatedAt?: Date;
  cancelledAt?: Date;
  cancellationEffectiveAt?: Date;
  createdAt: Date;
  paymentReference: string;
  renewedFromSubscriptionId?: ObjectId;
  authUser: { name: string; email: string };
  profile?: { fullName: string; memberNumber: string } | null;
};

type DirectoryPaymentRow = {
  _id: ObjectId;
  memberUserId: string;
  subscriptionId: ObjectId;
  reference: string;
  provider: "paystack";
  status: PaymentTransactionRecord["status"];
  amountKobo: number;
  currency: "NGN";
  providerTransactionId?: string;
  paidAt?: Date;
  requiresReview?: boolean;
  lateSuccessDetectedAt?: Date;
  createdAt: Date;
  authUser: { name: string; email: string };
  profile?: { fullName: string; memberNumber: string } | null;
};

export type MembershipPlanView = MembershipPlanSnapshot & {
  id: string;
  status?: MembershipPlanRecord["status"];
  displayOrder?: number;
  createdAt?: string;
  updatedAt?: string;
};

export type MemberSubscriptionView = {
  id: string;
  planName: string;
  benefits: string[];
  status: SubscriptionRecord["status"];
  amountNaira: number;
  currency: "NGN";
  startsAt: string | null;
  expiresAt: string | null;
  activatedAt: string | null;
  cancellationEffectiveAt: string | null;
  cancelledAt: string | null;
  createdAt: string;
  renewedFromSubscriptionId: string | null;
  paymentReference: string;
};

export type MemberPaymentView = {
  reference: string;
  status: PaymentTransactionRecord["status"];
  amountNaira: number;
  currency: "NGN";
  provider: "paystack";
  createdAt: string;
  paidAt: string | null;
  subscriptionId: string;
};

export type MemberMembershipData = {
  memberNumber: string;
  plans: MembershipPlanView[];
  subscriptions: MemberSubscriptionView[];
  payments: MemberPaymentView[];
  pendingCheckout: {
    reference: string;
    authorizationUrl: string | null;
    planId: string;
    planName: string;
  } | null;
};

export type MembershipPlanDirectoryEntry = MembershipPlanView & {
  status: MembershipPlanRecord["status"];
  displayOrder: number;
  createdAt: string;
  updatedAt: string;
};

export type AdminSubscriptionView = {
  id: string;
  memberUserId: string;
  memberName: string;
  memberNumber: string | null;
  memberEmail: string | null;
  planName: string;
  amountNaira: number;
  currency: "NGN";
  status: SubscriptionRecord["status"];
  startsAt: string | null;
  expiresAt: string | null;
  activatedAt: string | null;
  cancelledAt: string | null;
  cancellationEffectiveAt: string | null;
  createdAt: string;
  paymentReference: string;
  renewedFromSubscriptionId: string | null;
};

export type AdminPaymentView = {
  id: string;
  memberUserId: string;
  memberName: string;
  memberNumber: string | null;
  memberEmail: string | null;
  subscriptionId: string;
  reference: string;
  provider: "paystack";
  status: PaymentTransactionRecord["status"];
  amountNaira: number;
  currency: "NGN";
  providerTransactionId: string | null;
  paidAt: string | null;
  requiresReview: boolean;
  lateSuccessDetectedAt: string | null;
  createdAt: string;
};

export type MemberPaymentHistoryEntry = {
  id: string;
  reference: string;
  status: PaymentTransactionRecord["status"];
  amountNaira: number;
  currency: "NGN";
  provider: "paystack";
  paidAt: string | null;
  createdAt: string;
  requiresReview: boolean;
  lateSuccessDetectedAt: string | null;
};

function isAdmin(actor: AuthActor): boolean {
  return actor.role === "Owner" || actor.role === "Administrator";
}

function requirePermission(actor: AuthActor, permission: Parameters<typeof hasPermission>[1]): void {
  if (!isAdmin(actor) || !hasPermission(actor, permission)) {
    throw new Error("You do not have permission to manage memberships.");
  }
}

function toObjectId(value: string): ObjectId | null {
  return /^[a-f\d]{24}$/i.test(value) ? new ObjectId(value) : null;
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function planCollection(db: Db) {
  return db.collection<MembershipPlanRecord>("membershipPlans");
}

function subscriptionCollection(db: Db) {
  return db.collection<SubscriptionRecord>("subscriptions");
}

function paymentCollection(db: Db) {
  return db.collection<PaymentTransactionRecord>("paymentTransactions");
}

async function expireElapsedSubscriptions(db: Db, now = new Date()): Promise<void> {
  await subscriptionCollection(db).updateMany(
    {
      gymId: GYM_ID,
      status: { $in: ["active", "suspended"] },
      expiresAt: { $lte: now },
    },
    {
      $set: { status: "expired", updatedAt: now },
      $unset: { suspendedAt: "", suspendedFromStatus: "" },
    },
  );
}

export async function ensureMembershipIndexes(db?: Db): Promise<void> {
  const database = db ?? (await getDb());
  await ensureDatabaseIndexGroup(database, "membership");
}

function safeDate(value: Date | null | undefined): string | null {
  return value instanceof Date && !Number.isNaN(value.getTime()) ? value.toISOString() : null;
}

async function writeFailureAudit(
  db: Db,
  actorUserId: string,
  targetUserId: string | undefined,
  action: AuditAction,
  changedSections: string[],
): Promise<void> {
  try {
    await writeAuditEntry(
      { actorUserId, ...(targetUserId ? { targetUserId } : {}), action, changedSections },
      db,
    );
  } catch (error) {
    console.error(
      "Membership failure audit could not be written:",
      error instanceof Error ? error.name : "UnknownError",
    );
  }
}

export async function createMembershipPlan(
  actor: AuthActor,
  input: unknown,
  db?: Db,
): Promise<string> {
  requirePermission(actor, "membership-plans:write");
  const parsed = membershipPlanInputSchema.parse(input);
  const database = db ?? (await getDb());
  await ensureMembershipIndexes(database);
  const now = new Date();
  const planId = new ObjectId();
  const plan: MembershipPlanRecord = {
    ...parsed,
    _id: planId,
    gymId: GYM_ID,
    status: "draft",
    createdBy: actor.userId,
    createdAt: now,
    updatedAt: now,
  };
  await writeAuditEntry(
    {
      actorUserId: actor.userId,
      targetUserId: actor.userId,
      action: "membership.plan.create.attempted",
      changedSections: Object.keys(parsed),
    },
    database,
  );
  try {
    await planCollection(database).insertOne(plan);
    await writeAuditEntry(
      {
        actorUserId: actor.userId,
        targetUserId: actor.userId,
        action: "membership.plan.created",
        changedSections: Object.keys(parsed),
      },
      database,
    );
    return planId.toHexString();
  } catch (error) {
    await writeFailureAudit(
      database,
      actor.userId,
      actor.userId,
      "membership.plan.create.failed",
      Object.keys(parsed),
    );
    throw error;
  }
}

export async function updateMembershipPlan(
  actor: AuthActor,
  planId: string,
  input: unknown,
  db?: Db,
): Promise<void> {
  requirePermission(actor, "membership-plans:write");
  const objectId = toObjectId(planId);
  if (!objectId) throw new Error("Membership plan not found.");
  const parsed = membershipPlanInputSchema.parse(input);
  const database = db ?? (await getDb());
  await ensureMembershipIndexes(database);
  await writeAuditEntry(
    {
      actorUserId: actor.userId,
      targetUserId: actor.userId,
      action: "membership.plan.update.attempted",
      changedSections: Object.keys(parsed),
    },
    database,
  );
  try {
    const updated = await planCollection(database).updateOne(
      { _id: objectId, gymId: GYM_ID, status: { $ne: "archived" } },
      { $set: { ...parsed, updatedAt: new Date() } },
    );
    if (!updated.matchedCount) throw new Error("Membership plan not found or archived.");
    await writeAuditEntry(
      {
        actorUserId: actor.userId,
        targetUserId: actor.userId,
        action: "membership.plan.updated",
        changedSections: Object.keys(parsed),
      },
      database,
    );
  } catch (error) {
    await writeFailureAudit(
      database,
      actor.userId,
      actor.userId,
      "membership.plan.update.failed",
      Object.keys(parsed),
    );
    throw error;
  }
}

export async function setMembershipPlanStatus(
  actor: AuthActor,
  planId: string,
  status: "draft" | "published" | "archived",
  db?: Db,
): Promise<void> {
  requirePermission(actor, "membership-plans:write");
  const objectId = toObjectId(planId);
  if (!objectId) throw new Error("Membership plan not found.");
  const database = db ?? (await getDb());
  await ensureMembershipIndexes(database);
  const plans = planCollection(database);
  const current = await plans.findOne({ _id: objectId, gymId: GYM_ID });
  if (!current) throw new Error("Membership plan not found.");
  if (current.status === "archived" && status !== "archived") {
    throw new Error("Archived membership plans cannot be republished.");
  }
  await writeAuditEntry(
    {
      actorUserId: actor.userId,
      targetUserId: actor.userId,
      action: "membership.plan.status.update.attempted",
      changedSections: [`status:${current.status}->${status}`],
    },
    database,
  );
  try {
    const updated = await plans.updateOne(
      { _id: objectId, gymId: GYM_ID, status: current.status },
      { $set: { status, updatedAt: new Date() } },
    );
    if (!updated.matchedCount) throw new Error("Membership plan changed before this update.");
    await writeAuditEntry(
      {
        actorUserId: actor.userId,
        targetUserId: actor.userId,
        action: "membership.plan.status.updated",
        changedSections: [`status:${current.status}->${status}`],
      },
      database,
    );
  } catch (error) {
    await writeFailureAudit(
      database,
      actor.userId,
      actor.userId,
      "membership.plan.status.update.failed",
      [`status:${current.status}->${status}`],
    );
    throw error;
  }
}

export async function getMembershipPlanDirectory(
  actor: AuthActor,
  query: unknown,
  db?: Db,
): Promise<{ plans: MembershipPlanDirectoryEntry[]; total: number; page: number; pageSize: number }> {
  requirePermission(actor, "membership-plans:read");
  const parsed = membershipPlanQuerySchema.parse(query);
  const database = db ?? (await getDb());
  await ensureMembershipIndexes(database);
  const filter: Document = { gymId: GYM_ID };
  if (parsed.status !== "all") filter.status = parsed.status;
  if (parsed.q) filter.name = { $regex: escapeRegex(parsed.q), $options: "i" };
  const [plans, total] = await Promise.all([
    planCollection(database)
      .find(filter)
      .sort({ displayOrder: 1, createdAt: 1 })
      .skip((parsed.page - 1) * parsed.pageSize)
      .limit(parsed.pageSize)
      .toArray(),
    planCollection(database).countDocuments(filter),
  ]);
  return {
    plans: plans.map((plan) => ({
      id: plan._id.toHexString(),
      name: plan.name,
      description: plan.description,
      priceNaira: plan.priceNaira,
      duration: plan.duration,
      durationUnit: plan.durationUnit,
      benefits: plan.benefits,
      accessRestrictions: plan.accessRestrictions,
      status: plan.status,
      displayOrder: plan.displayOrder,
      createdAt: plan.createdAt.toISOString(),
      updatedAt: plan.updatedAt.toISOString(),
    })),
    total,
    page: parsed.page,
    pageSize: parsed.pageSize,
  };
}

export async function getPublishedMembershipPlans(db?: Db): Promise<MembershipPlanRecord[]> {
  const database = db ?? (await getDb());
  await ensureMembershipIndexes(database);
  return planCollection(database)
    .find({ gymId: GYM_ID, status: "published" })
    .sort({ displayOrder: 1, createdAt: 1 })
    .toArray();
}

export function addMembershipDuration(
  startAt: Date,
  duration: number,
  unit: MembershipPlanInput["durationUnit"],
): Date {
  if (!Number.isFinite(startAt.getTime()) || !Number.isSafeInteger(duration) || duration < 1) {
    throw new RangeError("A valid start date and positive whole-number duration are required.");
  }
  const result = new Date(startAt);
  if (unit === "day" || unit === "week") {
    const days = unit === "week" ? duration * 7 : duration;
    result.setUTCDate(result.getUTCDate() + days);
    return result;
  }
  const monthCount = unit === "year" ? duration * 12 : duration;
  const targetMonthIndex = result.getUTCFullYear() * 12 + result.getUTCMonth() + monthCount;
  const targetYear = Math.floor(targetMonthIndex / 12);
  const targetMonth = targetMonthIndex % 12;
  const lastDay = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  const originalDay = result.getUTCDate();
  result.setUTCDate(1);
  result.setUTCFullYear(targetYear, targetMonth, Math.min(originalDay, lastDay));
  return result;
}

export function calculateSubscriptionStart(
  verifiedAt: Date,
  currentExpiry: Date | null,
): Date {
  if (!Number.isFinite(verifiedAt.getTime())) {
    throw new RangeError("A valid payment verification date is required.");
  }
  if (currentExpiry && Number.isFinite(currentExpiry.getTime()) && currentExpiry > verifiedAt) {
    return new Date(currentExpiry);
  }
  return new Date(verifiedAt);
}

export function matchesMembershipRestrictions(
  restrictions: AccessRestrictions,
  at: Date,
  facilityId?: string,
): boolean {
  if (restrictions.allowedFacilityIds.length) {
    if (!facilityId || !restrictions.allowedFacilityIds.includes(facilityId)) return false;
  }
  if (!restrictions.allowedWeekdays.length && !restrictions.timeWindows.length) return true;
  if (!restrictions.timezone) return false;

  const values = new Intl.DateTimeFormat("en-US", {
    timeZone: restrictions.timezone,
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(at);
  const weekday = values.find((part) => part.type === "weekday")?.value;
  const dayIndex = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(weekday ?? "");
  const hour = values.find((part) => part.type === "hour")?.value ?? "";
  const minute = values.find((part) => part.type === "minute")?.value ?? "";
  const localTime = `${hour.padStart(2, "0")}:${minute.padStart(2, "0")}`;

  if (restrictions.allowedWeekdays.length && !restrictions.allowedWeekdays.includes(dayIndex)) {
    return false;
  }
  if (
    restrictions.timeWindows.length &&
    !restrictions.timeWindows.some((window) => localTime >= window.start && localTime < window.end)
  ) {
    return false;
  }
  return true;
}

export type MembershipAccessResult = {
  eligible: boolean;
  reason: "active" | "not_found" | "not_started" | "expired" | "suspended" | "cancelled" | "access_restriction";
  subscriptionId?: string;
  planName?: string;
  startsAt?: string | null;
  expiresAt?: string | null;
};

export async function checkMembershipAccess(
  input: { memberUserId: string; at?: Date; facilityId?: string },
  db?: Db,
): Promise<MembershipAccessResult> {
  const database = db ?? (await getDb());
  await ensureMembershipIndexes(database);
  const at = input.at ?? new Date();
  if (!Number.isFinite(at.getTime())) throw new RangeError("A valid access-check date is required.");
  await expireElapsedSubscriptions(database, at);

  const records = await subscriptionCollection(database)
    .find({
      gymId: GYM_ID,
      memberUserId: input.memberUserId,
      status: { $in: ["active", "expired", "cancelled", "suspended"] },
    })
    .sort({ expiresAt: -1, createdAt: -1 })
    .limit(50)
    .toArray();

  for (const subscription of records) {
    const startsAt = subscription.startsAt;
    const expiresAt = subscription.expiresAt;
    if (!startsAt || !expiresAt) continue;
    if (startsAt > at) continue;
    if (subscription.status === "suspended" && expiresAt > at) {
      return {
        eligible: false,
        reason: "suspended",
        subscriptionId: subscription._id.toHexString(),
      };
    }
    const cancellationStillAllowsAccess =
      subscription.status === "cancelled" &&
      subscription.cancellationEffectiveAt instanceof Date &&
      subscription.cancellationEffectiveAt > at;
    if (subscription.status !== "active" && !cancellationStillAllowsAccess) continue;
    if (expiresAt <= at) continue;
    if (!matchesMembershipRestrictions(subscription.planSnapshot.accessRestrictions, at, input.facilityId)) {
      return {
        eligible: false,
        reason: "access_restriction",
        subscriptionId: subscription._id.toHexString(),
        planName: subscription.planSnapshot.name,
        startsAt: safeDate(startsAt),
        expiresAt: safeDate(expiresAt),
      };
    }
    return {
      eligible: true,
      reason: "active",
      subscriptionId: subscription._id.toHexString(),
      planName: subscription.planSnapshot.name,
      startsAt: safeDate(startsAt),
      expiresAt: safeDate(expiresAt),
    };
  }

  const latest = records[0];
  if (latest?.expiresAt && latest.expiresAt <= at) {
    return { eligible: false, reason: "expired", subscriptionId: latest._id.toHexString() };
  }
  if (latest?.status === "suspended") {
    return { eligible: false, reason: "suspended", subscriptionId: latest._id.toHexString() };
  }
  if (latest?.status === "cancelled") {
    return { eligible: false, reason: "cancelled", subscriptionId: latest._id.toHexString() };
  }
  if (latest?.startsAt && latest.startsAt > at) {
    return { eligible: false, reason: "not_started", subscriptionId: latest._id.toHexString() };
  }
  return { eligible: false, reason: "not_found" };
}

export async function getMemberMembershipData(
  actor: AuthActor,
  db?: Db,
): Promise<MemberMembershipData> {
  if (actor.role !== "Member") throw new Error("Member access is required.");
  const database = db ?? (await getDb());
  await ensureMembershipIndexes(database);
  const profile = await ensureMemberProfile(actor.userId, actor.userId, database);
  await expireElapsedSubscriptions(database);
  const [plans, subscriptions, payments] = await Promise.all([
    getPublishedMembershipPlans(database),
    subscriptionCollection(database)
      .find({ gymId: GYM_ID, memberUserId: actor.userId })
      .sort({ createdAt: -1 })
      .limit(50)
      .toArray(),
    paymentCollection(database)
      .find({ gymId: GYM_ID, memberUserId: actor.userId })
      .sort({ createdAt: -1 })
      .limit(50)
      .toArray(),
  ]);
  const pendingSubscription = subscriptions.find((entry) => entry.status === "pending");
  const pendingPayment = pendingSubscription
    ? payments.find((entry) => entry.reference === pendingSubscription.paymentReference)
    : undefined;
  // The subscription list is already in hand, so only the sign-up declaration needs a read here.
  const pricingTier = pricingTierFromFacts({
    student: await readStudentFlag(database, actor.userId),
    hasActivatedSubscription: subscriptions.some((subscription) => Boolean(subscription.activatedAt)),
  });

  return {
    memberNumber: profile.memberNumber,
    // Priced through the same module checkout charges with, so the workspace can never advertise a
    // figure the till will not honour.
    plans: plans.map((plan) => {
      const priced = priceForTier(plan.priceNaira, pricingTier);
      return {
        id: plan._id.toHexString(),
        name: plan.name,
        description: plan.description,
        priceNaira: priced.priceNaira,
        basePriceNaira: priced.basePriceNaira,
        pricingTier,
        discountPercent: priced.discountPercent,
        duration: plan.duration,
        durationUnit: plan.durationUnit,
        benefits: plan.benefits,
        accessRestrictions: plan.accessRestrictions,
      };
    }),
    subscriptions: subscriptions.map((subscription) => ({
      id: subscription._id.toHexString(),
      planName: subscription.planSnapshot.name,
      benefits: subscription.planSnapshot.benefits,
      status: subscription.status,
      amountNaira: subscription.amountKobo / 100,
      currency: subscription.currency,
      startsAt: safeDate(subscription.startsAt),
      expiresAt: safeDate(subscription.expiresAt),
      activatedAt: safeDate(subscription.activatedAt),
      cancellationEffectiveAt: safeDate(subscription.cancellationEffectiveAt),
      cancelledAt: safeDate(subscription.cancelledAt),
      createdAt: subscription.createdAt.toISOString(),
      renewedFromSubscriptionId: subscription.renewedFromSubscriptionId?.toHexString() ?? null,
      paymentReference: subscription.paymentReference,
    })),
    payments: payments.map((payment) => ({
      reference: payment.reference,
      status: payment.status,
      amountNaira: payment.amountKobo / 100,
      currency: payment.currency,
      provider: payment.provider,
      createdAt: payment.createdAt.toISOString(),
      paidAt: safeDate(payment.paidAt),
      subscriptionId: payment.subscriptionId.toHexString(),
    })),
    pendingCheckout:
      pendingSubscription && pendingPayment
        ? {
            reference: pendingPayment.reference,
            authorizationUrl: pendingPayment.authorizationUrl ?? null,
            planId: pendingSubscription.planId.toHexString(),
            planName: pendingSubscription.planSnapshot.name,
          }
        : null,
  };
}

function memberLookupStages(): Document[] {
  return [
    {
      $lookup: {
        from: "user",
        let: { linkedUserId: "$memberUserId" },
        pipeline: [
          { $match: { $expr: { $eq: [{ $toString: "$_id" }, "$$linkedUserId"] } } },
          { $project: { _id: 0, name: 1, email: 1 } },
        ],
        as: "authUser",
      },
    },
    { $unwind: "$authUser" },
    {
      $lookup: {
        from: "memberProfiles",
        let: { linkedUserId: "$memberUserId" },
        pipeline: [
          {
            $match: {
              gymId: GYM_ID,
              $expr: { $eq: ["$userId", "$$linkedUserId"] },
            },
          },
          { $project: { _id: 0, fullName: 1, memberNumber: 1 } },
        ],
        as: "profile",
      },
    },
    { $unwind: { path: "$profile", preserveNullAndEmptyArrays: true } },
  ];
}

function applyMemberSearch(
  pipeline: Document[],
  search: string,
  includeEmail: boolean,
): void {
  const escaped = escapeRegex(search);
  if (!escaped) return;
  const expression = new RegExp(escaped, "i");
  pipeline.push({
    $match: {
      $or: [
        { "authUser.name": expression },
        { "profile.fullName": expression },
        { "profile.memberNumber": expression },
        { reference: expression },
        ...(includeEmail ? [{ "authUser.email": expression }] : []),
      ],
    },
  });
}

export async function getAdminSubscriptions(
  actor: AuthActor,
  query: unknown,
  db?: Db,
): Promise<{ subscriptions: AdminSubscriptionView[]; total: number; page: number; pageSize: number }> {
  requirePermission(actor, "subscriptions:read");
  const parsed = subscriptionQuerySchema.parse(query);
  const database = db ?? (await getDb());
  await ensureMembershipIndexes(database);
  await expireElapsedSubscriptions(database);
  const pipeline: Document[] = [
    { $match: { gymId: GYM_ID, ...(parsed.status === "all" ? {} : { status: parsed.status }) } },
    ...memberLookupStages(),
  ];
  applyMemberSearch(pipeline, parsed.q, hasPermission(actor, "members:private:read"));
  pipeline.push(
    { $sort: { createdAt: -1, _id: -1 } },
    {
      $facet: {
        data: [
          { $skip: (parsed.page - 1) * parsed.pageSize },
          { $limit: parsed.pageSize },
          {
            $project: {
              _id: 1,
              memberUserId: 1,
              status: 1,
              amountKobo: 1,
              currency: 1,
              startsAt: 1,
              expiresAt: 1,
              activatedAt: 1,
              cancelledAt: 1,
              cancellationEffectiveAt: 1,
              createdAt: 1,
              renewedFromSubscriptionId: 1,
              paymentReference: 1,
              planSnapshot: 1,
              authUser: 1,
              profile: 1,
            },
          },
        ],
        meta: [{ $count: "total" }],
      },
    },
  );
  const [result] = await subscriptionCollection(database)
    .aggregate<{ data: DirectorySubscriptionRow[]; meta: Array<{ total: number }> }>(pipeline)
    .toArray();

  return {
    subscriptions: (result?.data ?? []).map((subscription) => ({
      id: subscription._id.toHexString(),
      memberUserId: subscription.memberUserId,
      memberName: subscription.profile?.fullName ?? subscription.authUser.name,
      memberNumber: subscription.profile?.memberNumber ?? null,
      memberEmail: hasPermission(actor, "members:private:read") ? subscription.authUser.email : null,
      planName: subscription.planSnapshot.name,
      amountNaira: subscription.amountKobo / 100,
      currency: subscription.currency,
      status: subscription.status,
      startsAt: safeDate(subscription.startsAt),
      expiresAt: safeDate(subscription.expiresAt),
      activatedAt: safeDate(subscription.activatedAt),
      cancelledAt: safeDate(subscription.cancelledAt),
      cancellationEffectiveAt: safeDate(subscription.cancellationEffectiveAt),
      createdAt: subscription.createdAt.toISOString(),
      paymentReference: subscription.paymentReference,
      renewedFromSubscriptionId: subscription.renewedFromSubscriptionId?.toHexString() ?? null,
    })),
    total: result?.meta[0]?.total ?? 0,
    page: parsed.page,
    pageSize: parsed.pageSize,
  };
}

export async function getAdminPayments(
  actor: AuthActor,
  query: unknown,
  db?: Db,
): Promise<{ payments: AdminPaymentView[]; total: number; page: number; pageSize: number }> {
  requirePermission(actor, "payments:read");
  const parsed = paymentQuerySchema.parse(query);
  const database = db ?? (await getDb());
  await ensureMembershipIndexes(database);
  const filter: Document = { gymId: GYM_ID };
  if (parsed.status !== "all") filter.status = parsed.status;
  if (parsed.from || parsed.to) {
    const dateFilter: Document = {};
    if (parsed.from) dateFilter.$gte = new Date(`${parsed.from}T00:00:00.000Z`);
    if (parsed.to) {
      const exclusiveEnd = new Date(`${parsed.to}T00:00:00.000Z`);
      exclusiveEnd.setUTCDate(exclusiveEnd.getUTCDate() + 1);
      dateFilter.$lt = exclusiveEnd;
    }
    filter.createdAt = dateFilter;
  }
  const pipeline: Document[] = [{ $match: filter }, ...memberLookupStages()];
  applyMemberSearch(pipeline, parsed.q, hasPermission(actor, "members:private:read"));
  pipeline.push(
    { $sort: { createdAt: -1, _id: -1 } },
    {
      $facet: {
        data: [
          { $skip: (parsed.page - 1) * parsed.pageSize },
          { $limit: parsed.pageSize },
          {
            $project: {
              _id: 1,
              memberUserId: 1,
              subscriptionId: 1,
              reference: 1,
              provider: 1,
              status: 1,
              amountKobo: 1,
              currency: 1,
              providerTransactionId: 1,
              paidAt: 1,
              requiresReview: 1,
              lateSuccessDetectedAt: 1,
              createdAt: 1,
              authUser: 1,
              profile: 1,
            },
          },
        ],
        meta: [{ $count: "total" }],
      },
    },
  );
  const [result] = await paymentCollection(database)
    .aggregate<{ data: DirectoryPaymentRow[]; meta: Array<{ total: number }> }>(pipeline)
    .toArray();

  return {
    payments: (result?.data ?? []).map((payment) => ({
      id: payment._id.toHexString(),
      memberUserId: payment.memberUserId,
      memberName: payment.profile?.fullName ?? payment.authUser.name,
      memberNumber: payment.profile?.memberNumber ?? null,
      memberEmail: hasPermission(actor, "members:private:read") ? payment.authUser.email : null,
      subscriptionId: payment.subscriptionId.toHexString(),
      reference: payment.reference,
      provider: payment.provider,
      status: payment.status,
      amountNaira: payment.amountKobo / 100,
      currency: payment.currency,
      providerTransactionId: payment.providerTransactionId ?? null,
      paidAt: safeDate(payment.paidAt),
      requiresReview: payment.requiresReview === true,
      lateSuccessDetectedAt: safeDate(payment.lateSuccessDetectedAt),
      createdAt: payment.createdAt.toISOString(),
    })),
    total: result?.meta[0]?.total ?? 0,
    page: parsed.page,
    pageSize: parsed.pageSize,
  };
}

export async function getMemberPaymentHistoryForAdmin(
  actor: AuthActor,
  memberUserId: string,
  db?: Db,
): Promise<MemberPaymentHistoryEntry[]> {
  requirePermission(actor, "payments:read");
  const database = db ?? (await getDb());
  const payments = await paymentCollection(database)
    .find({ gymId: GYM_ID, memberUserId })
    .sort({ createdAt: -1 })
    .limit(50)
    .toArray();
  return payments.map((payment) => ({
    id: payment._id.toHexString(),
    reference: payment.reference,
    status: payment.status,
    amountNaira: payment.amountKobo / 100,
    currency: payment.currency,
    provider: payment.provider,
    paidAt: safeDate(payment.paidAt),
    createdAt: payment.createdAt.toISOString(),
    requiresReview: payment.requiresReview === true,
    lateSuccessDetectedAt: safeDate(payment.lateSuccessDetectedAt),
  }));
}

async function cancelSubscriptionThroughExpiry(
  subscription: SubscriptionRecord,
  actor: AuthActor,
  db: Db,
): Promise<void> {
  if (!subscription.expiresAt || subscription.expiresAt <= new Date()) {
    throw new Error("Only a current subscription can be cancelled.");
  }
  const now = new Date();
  const updated = await subscriptionCollection(db).updateOne(
    { _id: subscription._id, gymId: GYM_ID, status: "active" },
    {
      $set: {
        status: "cancelled",
        cancelledAt: now,
        cancellationEffectiveAt: subscription.expiresAt,
        updatedAt: now,
      },
    },
  );
  if (!updated.matchedCount) throw new Error("The subscription could not be cancelled.");
  await writeAuditEntry(
    {
      actorUserId: actor.userId,
      targetUserId: subscription.memberUserId,
      action: "subscription.status.updated",
      changedSections: ["status:active->cancelled", "access:until-expiry"],
    },
    db,
  );
}

export async function cancelMemberSubscription(
  actor: AuthActor,
  subscriptionId: string,
  db?: Db,
): Promise<void> {
  if (actor.role !== "Member") throw new Error("Member access is required.");
  const objectId = toObjectId(subscriptionId);
  if (!objectId) throw new Error("Subscription not found.");
  const database = db ?? (await getDb());
  await ensureMembershipIndexes(database);
  const subscription = await subscriptionCollection(database).findOne({
    _id: objectId,
    gymId: GYM_ID,
    memberUserId: actor.userId,
    status: "active",
  });
  if (!subscription) throw new Error("Current subscription not found.");
  await writeAuditEntry(
    {
      actorUserId: actor.userId,
      targetUserId: subscription.memberUserId,
      action: "subscription.status.update.attempted",
      changedSections: ["status:active->cancelled", "access:until-expiry"],
    },
    database,
  );
  try {
    await cancelSubscriptionThroughExpiry(subscription, actor, database);
  } catch (error) {
    await writeFailureAudit(
      database,
      actor.userId,
      subscription.memberUserId,
      "subscription.status.update.failed",
      ["status:active->cancelled"],
    );
    throw error;
  }
}

export async function setSubscriptionAdministrativeStatus(
  actor: AuthActor,
  subscriptionId: string,
  action: "suspend" | "reactivate" | "cancel",
  db?: Db,
): Promise<void> {
  requirePermission(actor, "subscriptions:manage");
  const objectId = toObjectId(subscriptionId);
  if (!objectId) throw new Error("Subscription not found.");
  const database = db ?? (await getDb());
  await ensureMembershipIndexes(database);
  await expireElapsedSubscriptions(database);
  const subscriptions = subscriptionCollection(database);
  const subscription = await subscriptions.findOne({ _id: objectId, gymId: GYM_ID });
  if (!subscription) throw new Error("Subscription not found.");
  const allowed =
    (action === "suspend" && subscription.status === "active") ||
    (action === "reactivate" && subscription.status === "suspended") ||
    (action === "cancel" && subscription.status === "active");
  if (!allowed) throw new Error("This subscription cannot make that status change.");

  const auditSections = [`status:${subscription.status}->${action}`];
  await writeAuditEntry(
    {
      actorUserId: actor.userId,
      targetUserId: subscription.memberUserId,
      action: "subscription.status.update.attempted",
      changedSections: auditSections,
    },
    database,
  );
  try {
    if (action === "cancel") {
      await cancelSubscriptionThroughExpiry(subscription, actor, database);
    } else {
      const now = new Date();
      if (action === "suspend") {
        const updated = await subscriptions.updateOne(
          { _id: objectId, gymId: GYM_ID, status: "active" },
          {
            $set: {
              status: "suspended",
              suspendedFromStatus: "active",
              suspendedAt: now,
              updatedAt: now,
            },
          },
        );
        if (!updated.matchedCount) throw new Error("Subscription status changed before this update.");
      } else {
        const nextStatus: "active" | "cancelled" =
          subscription.suspendedFromStatus ?? "active";
        const updated = await subscriptions.updateOne(
          { _id: objectId, gymId: GYM_ID, status: "suspended" },
          {
            $set: { status: nextStatus, updatedAt: now },
            $unset: { suspendedAt: "", suspendedFromStatus: "" },
          },
        );
        if (!updated.matchedCount) throw new Error("Subscription status changed before this update.");
      }
    }
    if (action !== "cancel") {
      await writeAuditEntry(
        {
          actorUserId: actor.userId,
          targetUserId: subscription.memberUserId,
          action: "subscription.status.updated",
          changedSections: auditSections,
        },
        database,
      );
    }
  } catch (error) {
    await writeFailureAudit(
      database,
      actor.userId,
      subscription.memberUserId,
      "subscription.status.update.failed",
      auditSections,
    );
    throw error;
  }
}
