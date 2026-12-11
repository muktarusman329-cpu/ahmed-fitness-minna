import "server-only";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { ObjectId, type ClientSession, type Db } from "mongodb";
import { checkoutRequestSchema } from "@/config/membership-schema";
import { getDb, withDatabaseTransaction } from "@/lib/mongodb";
import { priceForTier } from "@/lib/pricing";
import type { AuthActor } from "@/lib/authorization";
import { ensureMemberProfile } from "@/server/member-management";
import { resolvePricingTier } from "@/server/pricing";
import {
  addMembershipDuration,
  calculateSubscriptionStart,
  ensureMembershipIndexes,
  type MembershipPlanRecord,
  type PaymentTransactionRecord,
  type SubscriptionRecord,
} from "@/server/membership-service";
import { ensureIdentityIndexes, GYM_ID, writeAuditEntry } from "@/server/identity";

type PaystackTransaction = {
  status: string;
  reference: string;
  amount: number;
  currency: string;
  id: number;
  paid_at?: string | null;
};

type PaystackInitializeResponse = {
  authorization_url: string;
  reference: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function getSecretKey(): string {
  const key = process.env.PAYSTACK_SECRET_KEY;
  if (!key?.trim()) throw new Error("Paystack is not configured.");
  return key.trim();
}

function getSiteOrigin(): string {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL;
  if (!siteUrl) throw new Error("The canonical site URL is not configured.");
  const url = new URL(siteUrl);
  if (process.env.NODE_ENV === "production" && url.protocol !== "https:") {
    throw new Error("Paystack callbacks require HTTPS in production.");
  }
  return url.origin;
}

function payments(db: Db) {
  return db.collection<PaymentTransactionRecord>("paymentTransactions");
}

function subscriptions(db: Db) {
  return db.collection<SubscriptionRecord>("subscriptions");
}

function isDuplicateKey(error: unknown): boolean {
  return isRecord(error) && "code" in error && error.code === 11000;
}

async function fetchPaystack(
  path: string,
  options: { method: "GET" | "POST"; body?: Record<string, unknown> },
): Promise<{ response: Response; payload: unknown }> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15_000);
  try {
    const response = await fetch(`https://api.paystack.co${path}`, {
      method: options.method,
      headers: {
        Authorization: `Bearer ${getSecretKey()}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      ...(options.body ? { body: JSON.stringify(options.body) } : {}),
      signal: controller.signal,
      cache: "no-store",
    });
    const payload: unknown = await response.json().catch(() => null);
    return { response, payload };
  } finally {
    clearTimeout(timeout);
  }
}

function parseInitializeResponse(payload: unknown): PaystackInitializeResponse | null {
  if (
    !isRecord(payload) ||
    payload.status !== true ||
    !isRecord(payload.data) ||
    typeof payload.data.authorization_url !== "string" ||
    typeof payload.data.reference !== "string"
  ) {
    return null;
  }
  try {
    const authorizationUrl = new URL(payload.data.authorization_url);
    if (
      authorizationUrl.protocol !== "https:" ||
      authorizationUrl.hostname !== "checkout.paystack.com"
    ) {
      return null;
    }
    return {
      authorization_url: authorizationUrl.toString(),
      reference: payload.data.reference,
    };
  } catch {
    return null;
  }
}

function parseTransaction(payload: unknown): PaystackTransaction | null {
  if (
    !isRecord(payload) ||
    payload.status !== true ||
    !isRecord(payload.data) ||
    typeof payload.data.status !== "string" ||
    typeof payload.data.reference !== "string" ||
    typeof payload.data.amount !== "number" ||
    !Number.isSafeInteger(payload.data.amount) ||
    typeof payload.data.currency !== "string" ||
    typeof payload.data.id !== "number" ||
    !Number.isSafeInteger(payload.data.id)
  ) {
    return null;
  }
  return {
    status: payload.data.status,
    reference: payload.data.reference,
    amount: payload.data.amount,
    currency: payload.data.currency,
    id: payload.data.id,
    ...(typeof payload.data.paid_at === "string" || payload.data.paid_at === null
      ? { paid_at: payload.data.paid_at }
      : {}),
  };
}

export function isValidPaystackSignature(rawBody: string, signature: string, secret: string): boolean {
  if (!/^[a-f\d]{128}$/i.test(signature) || !secret) return false;
  const expected = createHmac("sha512", secret).update(rawBody, "utf8").digest();
  const supplied = Buffer.from(signature, "hex");
  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}

function makeReference(): string {
  return `AF-${randomBytes(18).toString("hex")}`;
}

async function recordInitializationFailure(
  db: Db,
  payment: PaymentTransactionRecord,
  state: "unknown" | "rejected",
): Promise<void> {
  const now = new Date();
  await payments(db).updateOne(
    { _id: payment._id, status: "pending" },
    { $set: { initializationState: state, updatedAt: now } },
  );
  if (state === "rejected") {
    await payments(db).updateOne(
      { _id: payment._id, status: "pending" },
      { $set: { status: "failed", failureCode: "provider_rejected", updatedAt: now } },
    );
    await subscriptions(db).updateOne(
      { _id: payment.subscriptionId, status: "pending" },
      { $set: { status: "failed", updatedAt: now } },
    );
  }
}

export async function initializeMemberCheckout(
  actor: AuthActor,
  input: unknown,
  db?: Db,
): Promise<{
  reference: string;
  status: PaymentTransactionRecord["status"];
  authorizationUrl: string | null;
}> {
  if (actor.role !== "Member") throw new Error("Member access is required.");
  const parsed = checkoutRequestSchema.parse(input);
  const database = db ?? (await getDb());
  await ensureMembershipIndexes(database);

  const byKey = await payments(database).findOne({
    gymId: GYM_ID,
    memberUserId: actor.userId,
    idempotencyKey: parsed.idempotencyKey,
  });
  if (byKey) {
    if (byKey.planId.toHexString() !== parsed.planId) {
      throw new Error("This checkout key is already associated with another plan.");
    }
    if (byKey.status === "pending" && !byKey.authorizationUrl) {
      throw new Error("The existing payment is still being prepared. Contact support if it does not appear shortly.");
    }
    return {
      reference: byKey.reference,
      status: byKey.status,
      authorizationUrl: byKey.authorizationUrl ?? null,
    };
  }

  const currentPending = await subscriptions(database).findOne({
    gymId: GYM_ID,
    memberUserId: actor.userId,
    status: "pending",
  });
  if (currentPending) {
    throw new Error("A membership payment is already pending for this account.");
  }

  const planId = new ObjectId(parsed.planId);
  const plan = await database
    .collection<MembershipPlanRecord>("membershipPlans")
    .findOne({ _id: planId, gymId: GYM_ID, status: "published" });
  if (!plan) throw new Error("This membership plan is not available.");
  // The registration discount is resolved from account records here, so a request body carrying a
  // percentage has no way to influence what Paystack is asked for. `resolvePricingTier` fails closed
  // to list price, which can never undercharge the member.
  const pricingTier = await resolvePricingTier(database, actor.userId);
  const priced = priceForTier(plan.priceNaira, pricingTier);
  const amountKobo = priced.priceNaira * 100;
  if (!Number.isSafeInteger(amountKobo) || amountKobo < 1) {
    throw new Error("The membership plan price is invalid.");
  }
  getSecretKey();
  const origin = getSiteOrigin();
  const profile = await ensureMemberProfile(actor.userId, actor.userId, database);
  const now = new Date();
  const reference = makeReference();
  const subscriptionId = new ObjectId();
  const paymentId = new ObjectId();
  const subscription: SubscriptionRecord = {
    _id: subscriptionId,
    gymId: GYM_ID,
    memberUserId: actor.userId,
    memberProfileId: profile._id ?? new ObjectId(),
    planId,
    planSnapshot: {
      name: plan.name,
      description: plan.description,
      // Kept equal to `amountKobo / 100` so the stored snapshot always agrees with what was charged;
      // the undiscounted figure is recorded alongside it instead of replacing it.
      priceNaira: priced.priceNaira,
      basePriceNaira: priced.basePriceNaira,
      pricingTier,
      discountPercent: priced.discountPercent,
      duration: plan.duration,
      durationUnit: plan.durationUnit,
      benefits: plan.benefits,
      accessRestrictions: plan.accessRestrictions,
    },
    paymentReference: reference,
    idempotencyKey: parsed.idempotencyKey,
    status: "pending",
    amountKobo,
    currency: "NGN",
    startsAt: null,
    expiresAt: null,
    createdAt: now,
    updatedAt: now,
  };
  const payment: PaymentTransactionRecord = {
    _id: paymentId,
    gymId: GYM_ID,
    memberUserId: actor.userId,
    memberProfileId: subscription.memberProfileId,
    subscriptionId,
    planId,
    reference,
    idempotencyKey: parsed.idempotencyKey,
    provider: "paystack",
    status: "pending",
    amountKobo,
    currency: "NGN",
    initializationState: "initializing",
    initializationAttemptedAt: now,
    createdAt: now,
    updatedAt: now,
  };

  await writeAuditEntry(
    {
      actorUserId: actor.userId,
      targetUserId: actor.userId,
      action: "membership.payment.initialize.attempted",
      changedSections: ["payment:pending", "subscription:pending"],
    },
    database,
  );

  try {
    await subscriptions(database).insertOne(subscription);
  } catch (error) {
    if (isDuplicateKey(error)) {
      const raced = await payments(database).findOne({
        gymId: GYM_ID,
        memberUserId: actor.userId,
        idempotencyKey: parsed.idempotencyKey,
      });
      if (raced?.authorizationUrl) {
        return {
          reference: raced.reference,
          status: raced.status,
          authorizationUrl: raced.authorizationUrl,
        };
      }
      throw new Error("A membership payment is already pending for this account.");
    }
    throw error;
  }

  try {
    await payments(database).insertOne(payment);
  } catch (error) {
    await subscriptions(database).updateOne(
      { _id: subscriptionId, status: "pending" },
      { $set: { status: "failed", updatedAt: new Date() } },
    );
    throw error;
  }

  let initialized: PaystackInitializeResponse | null = null;
  try {
    const { response, payload } = await fetchPaystack("/transaction/initialize", {
      method: "POST",
      body: {
        email: actor.email,
        amount: amountKobo,
        currency: "NGN",
        reference,
        callback_url: `${origin}/membership/return`,
        metadata: {
          gymId: GYM_ID,
          subscriptionId: subscriptionId.toHexString(),
        },
      },
    });
    initialized = parseInitializeResponse(payload);
    if (!response.ok || !initialized) {
      if (!response.ok || (isRecord(payload) && payload.status === false)) {
        await recordInitializationFailure(database, payment, "rejected");
        await writeAuditEntry(
          {
            actorUserId: actor.userId,
            targetUserId: actor.userId,
            action: "membership.payment.initialize.failed",
            changedSections: ["payment:provider-rejected"],
          },
          database,
        );
        throw new Error("Payment initialization was rejected.");
      }
      await recordInitializationFailure(database, payment, "unknown");
      throw new Error("Payment is awaiting provider confirmation. Try again later.");
    }
  } catch (error) {
    if (error instanceof Error && error.message === "Payment initialization was rejected.") throw error;
    await recordInitializationFailure(database, payment, "unknown");
    try {
      await writeAuditEntry(
        {
          actorUserId: actor.userId,
          targetUserId: actor.userId,
          action: "membership.payment.initialize.failed",
          changedSections: ["payment:provider-unavailable"],
        },
        database,
      );
    } catch (auditError) {
      console.error(
        "Payment initialization failure audit could not be written:",
        auditError instanceof Error ? auditError.name : "UnknownError",
      );
    }
    console.error(
      "Paystack transaction initialization failed:",
      error instanceof Error ? error.name : "UnknownError",
    );
    throw new Error("Payment initialization is temporarily unavailable.");
  }

  if (!initialized || initialized.reference !== reference) {
    await recordInitializationFailure(database, payment, "unknown");
    throw new Error("Payment is awaiting provider confirmation. Try again later.");
  }
  const saved = await payments(database).updateOne(
    { _id: paymentId, status: "pending", initializationState: "initializing" },
    {
      $set: {
        authorizationUrl: initialized.authorization_url,
        initializationState: "ready",
        updatedAt: new Date(),
      },
    },
  );
  if (!saved.matchedCount) {
    await recordInitializationFailure(database, payment, "unknown");
    throw new Error("Payment checkout could not be saved.");
  }
  await writeAuditEntry(
    {
      actorUserId: actor.userId,
      targetUserId: actor.userId,
      action: "membership.payment.initialized",
      changedSections: ["payment:pending"],
    },
    database,
  );
  return {
    reference,
    status: "pending",
    authorizationUrl: initialized.authorization_url,
  };
}

async function markTransactionFailed(
  db: Db,
  payment: PaymentTransactionRecord,
  failureCode: "provider_failed" | "verification_mismatch",
  actorUserId: string | null,
): Promise<void> {
  await ensureIdentityIndexes(db);
  await withDatabaseTransaction(db, async (session) => {
    const now = new Date();
    const changed = await payments(db).updateOne(
      { _id: payment._id, status: "pending" },
      { $set: { status: "failed", failureCode, updatedAt: now } },
      { session },
    );
    if (!changed.matchedCount) {
      const current = await payments(db).findOne({ _id: payment._id }, { session });
      // Either already failed (idempotent replay) or activated elsewhere; in
      // both cases there is nothing to fail.
      if (current) return;
      throw new Error("The failed payment could not be recorded.");
    }
    const failedSubscription = await subscriptions(db).updateOne(
      { _id: payment.subscriptionId, status: "pending" },
      { $set: { status: "failed", updatedAt: now } },
      { session },
    );
    if (!failedSubscription.matchedCount) {
      const currentSubscription = await subscriptions(db).findOne(
        { _id: payment.subscriptionId },
        { session },
      );
      if (currentSubscription?.status !== "failed") {
        throw new Error("The subscription could not be marked failed.");
      }
    }
    await writeAuditEntry(
      {
        actorUserId,
        targetUserId: payment.memberUserId,
        action: "membership.payment.activation.failed",
        changedSections: [`payment:${failureCode}`],
      },
      db,
      session,
    );
  });
}

async function getMembershipPeriod(
  db: Db,
  subscription: SubscriptionRecord,
  verifiedAt: Date,
  session?: ClientSession,
): Promise<{ startsAt: Date; expiresAt: Date; renewedFrom: ObjectId | null }> {
  const current = await subscriptions(db)
    .find(
      {
        gymId: GYM_ID,
        memberUserId: subscription.memberUserId,
        _id: { $ne: subscription._id },
        status: { $in: ["active", "cancelled"] },
        expiresAt: { $gt: verifiedAt },
      },
      session ? { session } : undefined,
    )
    .sort({ expiresAt: -1 })
    .limit(1)
    .next();
  const startsAt = calculateSubscriptionStart(verifiedAt, current?.expiresAt ?? null);
  const expiresAt = addMembershipDuration(
    startsAt,
    subscription.planSnapshot.duration,
    subscription.planSnapshot.durationUnit,
  );
  return { startsAt, expiresAt, renewedFrom: current?._id ?? null };
}

async function activateVerifiedPayment(
  db: Db,
  payment: PaymentTransactionRecord,
  providerTransaction: PaystackTransaction,
): Promise<"succeeded" | "pending" | "failed"> {
  if (
    providerTransaction.reference !== payment.reference ||
    providerTransaction.amount !== payment.amountKobo ||
    providerTransaction.currency !== "NGN"
  ) {
    await markTransactionFailed(db, payment, "verification_mismatch", payment.memberUserId);
    return "failed";
  }
  if (providerTransaction.status !== "success") {
    if (providerTransaction.status === "failed" || providerTransaction.status === "abandoned") {
      await markTransactionFailed(db, payment, "provider_failed", payment.memberUserId);
      return "failed";
    }
    return "pending";
  }

  await ensureIdentityIndexes(db);

  // The provider call has already happened; everything that commits the
  // membership (payment, subscription, audit) is one transaction.
  return withDatabaseTransaction<"succeeded" | "pending" | "failed">(db, async (session) => {
    const subscription = await subscriptions(db).findOne(
      {
        _id: payment.subscriptionId,
        gymId: GYM_ID,
        memberUserId: payment.memberUserId,
        paymentReference: payment.reference,
      },
      { session },
    );
    if (!subscription) throw new Error("The membership record for this payment could not be found.");

    let verifiedPayment = await payments(db).findOne({ _id: payment._id }, { session });
    if (!verifiedPayment) throw new Error("The payment record could not be found.");
    if (verifiedPayment.status === "failed") return "failed";

    if (verifiedPayment.status === "pending") {
      const verifiedAt = new Date();
      const period = await getMembershipPeriod(db, subscription, verifiedAt, session);
      const paidAt = providerTransaction.paid_at
        ? new Date(providerTransaction.paid_at)
        : verifiedAt;
      await payments(db).updateOne(
        { _id: payment._id, status: "pending" },
        {
          $set: {
            status: "succeeded",
            providerTransactionId: String(providerTransaction.id),
            paidAt: Number.isFinite(paidAt.getTime()) ? paidAt : verifiedAt,
            verifiedAt,
            membershipStartsAt: period.startsAt,
            membershipExpiresAt: period.expiresAt,
            ...(period.renewedFrom
              ? { membershipRenewedFromSubscriptionId: period.renewedFrom }
              : {}),
            updatedAt: verifiedAt,
          },
        },
        { session },
      );
      verifiedPayment = await payments(db).findOne({ _id: payment._id }, { session });
      if (!verifiedPayment) throw new Error("The verified payment record could not be reloaded.");
    }
    if (verifiedPayment.status !== "succeeded") return "failed";
    if (!verifiedPayment.membershipStartsAt || !verifiedPayment.membershipExpiresAt) {
      throw new Error("The verified payment has no saved membership period.");
    }

    const activated = await subscriptions(db).updateOne(
      { _id: subscription._id, gymId: GYM_ID, status: "pending" },
      {
        $set: {
          status: "active",
          startsAt: verifiedPayment.membershipStartsAt,
          expiresAt: verifiedPayment.membershipExpiresAt,
          activatedAt: verifiedPayment.verifiedAt ?? new Date(),
          ...(verifiedPayment.membershipRenewedFromSubscriptionId
            ? {
                renewedFromSubscriptionId:
                  verifiedPayment.membershipRenewedFromSubscriptionId,
              }
            : {}),
          updatedAt: new Date(),
        },
      },
      { session },
    );
    if (!activated.matchedCount) {
      const currentSubscription = await subscriptions(db).findOne(
        { _id: subscription._id },
        { session },
      );
      if (
        currentSubscription?.status !== "active" ||
        currentSubscription.startsAt?.getTime() !== verifiedPayment.membershipStartsAt.getTime() ||
        currentSubscription.expiresAt?.getTime() !== verifiedPayment.membershipExpiresAt.getTime()
      ) {
        throw new Error("The verified payment could not activate its membership.");
      }
    } else {
      await writeAuditEntry(
        {
          actorUserId: payment.memberUserId,
          targetUserId: payment.memberUserId,
          action: "membership.payment.verified",
          changedSections: ["payment:succeeded", "subscription:active"],
        },
        db,
        session,
      );
    }
    return "succeeded";
  });
}

async function recordLateSuccess(
  db: Db,
  payment: PaymentTransactionRecord,
  providerTransaction: PaystackTransaction,
  actorUserId: string | null,
): Promise<void> {
  const detectedAt = new Date();
  const matches =
    providerTransaction.reference === payment.reference &&
    providerTransaction.amount === payment.amountKobo &&
    providerTransaction.currency === "NGN";
  await ensureIdentityIndexes(db);
  await withDatabaseTransaction(db, async (session) => {
    const changed = await payments(db).updateOne(
      { _id: payment._id, status: "failed", requiresReview: { $ne: true } },
      {
        $set: {
          requiresReview: true,
          lateSuccessDetectedAt: detectedAt,
          lateSuccessProviderTransactionId: String(providerTransaction.id),
          lateSuccessReferenceMatched: matches,
          updatedAt: detectedAt,
        },
      },
      { session },
    );
    if (!changed.matchedCount) {
      const current = await payments(db).findOne({ _id: payment._id }, { session });
      if (current?.requiresReview === true) return;
      throw new Error("The late payment success could not be recorded for review.");
    }
    await writeAuditEntry(
      {
        actorUserId,
        targetUserId: payment.memberUserId,
        action: "membership.payment.late-success.detected",
        changedSections: [matches ? "payment:late-success" : "payment:late-success-mismatch"],
      },
      db,
      session,
    );
  });
}

async function verifyAndProcessPayment(
  db: Db,
  reference: string,
  actorUserId: string | null,
): Promise<{ status: "pending" | "succeeded" | "failed"; reference: string }> {
  const payment = await payments(db).findOne({ gymId: GYM_ID, reference });
  if (!payment) throw new Error("Payment reference not found.");
  await writeAuditEntry(
    {
      actorUserId,
      targetUserId: payment.memberUserId,
      action: "membership.payment.verify.attempted",
      changedSections: ["payment:verification-requested"],
    },
    db,
  );
  try {
    if (payment.status === "failed") {
      // A provider success on a payment we already failed must never be
      // ignored: flag it for admin review, but do not activate anything.
      const providerTransaction = await getVerifiedProviderTransaction(reference);
      if (providerTransaction?.status === "success") {
        await recordLateSuccess(db, payment, providerTransaction, actorUserId);
      }
      return { status: "failed", reference };
    }
    if (payment.status === "succeeded") {
      const subscription = await subscriptions(db).findOne({ _id: payment.subscriptionId });
      if (subscription?.status === "pending") {
        const providerTransaction = await getVerifiedProviderTransaction(reference);
        if (providerTransaction) {
          const status = await activateVerifiedPayment(db, payment, providerTransaction);
          return { status, reference };
        }
        throw new Error("Payment verification is unavailable.");
      }
      if (subscription?.status === "active") return { status: "succeeded", reference };
      throw new Error("The verified payment requires membership reconciliation.");
    }
    const providerTransaction = await getVerifiedProviderTransaction(reference);
    if (!providerTransaction) throw new Error("Payment verification is unavailable.");
    const status = await activateVerifiedPayment(db, payment, providerTransaction);
    return { status, reference };
  } catch (error) {
    try {
      await writeAuditEntry(
        {
          actorUserId,
          targetUserId: payment.memberUserId,
          action: "membership.payment.verify.failed",
          changedSections: ["payment:verification-error"],
        },
        db,
      );
    } catch (auditError) {
      console.error(
        "Payment verification failure audit could not be written:",
        auditError instanceof Error ? auditError.name : "UnknownError",
      );
    }
    throw error;
  }
}

async function getVerifiedProviderTransaction(reference: string): Promise<PaystackTransaction | null> {
  const encodedReference = encodeURIComponent(reference);
  const { response, payload } = await fetchPaystack(
    `/transaction/verify/${encodedReference}`,
    { method: "GET" },
  );
  if (!response.ok) return null;
  return parseTransaction(payload);
}

export async function verifyMemberPayment(
  actor: AuthActor,
  reference: string,
  db?: Db,
): Promise<{ status: "pending" | "succeeded" | "failed"; reference: string }> {
  if (actor.role !== "Member") throw new Error("Member access is required.");
  const database = db ?? (await getDb());
  await ensureMembershipIndexes(database);
  const payment = await payments(database).findOne({
    gymId: GYM_ID,
    reference,
    memberUserId: actor.userId,
  });
  if (!payment) throw new Error("Payment reference not found.");
  return verifyAndProcessPayment(database, reference, actor.userId);
}

export async function processPaystackWebhookEvent(
  event: unknown,
  db?: Db,
): Promise<"processed" | "ignored"> {
  if (
    !isRecord(event) ||
    (event.event !== "charge.success" && event.event !== "charge.failed") ||
    !isRecord(event.data) ||
    typeof event.data.reference !== "string"
  ) {
    return "ignored";
  }
  const database = db ?? (await getDb());
  await ensureMembershipIndexes(database);
  const existing = await payments(database).findOne({
    gymId: GYM_ID,
    reference: event.data.reference,
  });
  if (!existing) return "ignored";
  await verifyAndProcessPayment(database, existing.reference, null);
  return "processed";
}
