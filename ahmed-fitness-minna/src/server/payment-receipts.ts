import "server-only";
import { createHash } from "node:crypto";
import type { Db } from "mongodb";
import type { AuthActor } from "@/lib/authorization";
import { getDb } from "@/lib/mongodb";
import { GYM_ID } from "@/server/identity";
import type {
  MembershipPlanRecord,
  PaymentTransactionRecord,
  SubscriptionRecord,
} from "@/server/membership-service";

export type PaymentReceipt = {
  receiptNumber: string;
  paymentReference: string;
  providerTransactionId: string | null;
  customerName: string;
  customerEmail: string;
  memberNumber: string | null;
  planName: string;
  amountNaira: number;
  currency: string;
  transactionDate: string;
  paidAt: string | null;
  verifiedAt: string | null;
  membershipStartsAt: string | null;
  membershipExpiresAt: string | null;
  subscriptionStatus: SubscriptionRecord["status"] | null;
};

export type ReceiptResolution =
  | { state: "ready"; receipt: PaymentReceipt }
  | { state: "unverified"; paymentStatus: "pending" | "failed"; paymentReference: string }
  | { state: "unavailable"; paymentReference: string };

type MemberProfileRow = {
  gymId: string;
  userId: string;
  memberNumber: string;
  fullName: string;
};

/**
 * A receipt is a view over a transaction that was already verified and stored, so the
 * identifier is derived from that transaction instead of being minted per request. The
 * same payment therefore always yields the same receipt number, and repeated views or
 * re-verified webhooks cannot produce a second receipt.
 */
export function buildReceiptNumber(paymentId: string, reference: string): string {
  const digest = createHash("sha256")
    .update(`payment-receipt:${GYM_ID}:${paymentId}:${reference}`)
    .digest("hex")
    .slice(0, 12)
    .toUpperCase();
  return `AF-RCP-${digest}`;
}

function isoDate(value: Date | null | undefined): string | null {
  return value instanceof Date && !Number.isNaN(value.getTime()) ? value.toISOString() : null;
}

async function loadSubscription(
  db: Db,
  subscriptionId: unknown,
): Promise<SubscriptionRecord | null> {
  if (!subscriptionId || typeof (subscriptionId as { toHexString?: unknown }).toHexString !== "function") {
    return null;
  }
  return db
    .collection<SubscriptionRecord>("subscriptions")
    .findOne({ gymId: GYM_ID, _id: subscriptionId as SubscriptionRecord["_id"] });
}

async function loadPlanName(db: Db, payment: PaymentTransactionRecord): Promise<string | null> {
  const plan = await db
    .collection<MembershipPlanRecord>("membershipPlans")
    .findOne({ gymId: GYM_ID, _id: payment.planId });
  return plan?.name ?? null;
}

/**
 * Resolves a receipt for the signed-in member only. The lookup is scoped by
 * `gymId` and `memberUserId`, so a reference belonging to another member resolves to
 * `unavailable` rather than leaking that the transaction exists. Only a transaction the
 * server already marked `succeeded` can produce a receipt: pending, failed and
 * late-flagged payments never reach this branch.
 */
export async function resolveMemberReceipt(
  actor: AuthActor,
  reference: string,
  db?: Db,
): Promise<ReceiptResolution> {
  if (actor.role !== "Member") throw new Error("Member access is required.");
  const database = db ?? (await getDb());

  const payment = await database
    .collection<PaymentTransactionRecord>("paymentTransactions")
    .findOne({ gymId: GYM_ID, reference, memberUserId: actor.userId });
  if (!payment) return { state: "unavailable", paymentReference: reference };
  if (payment.status !== "succeeded") {
    return { state: "unverified", paymentStatus: payment.status, paymentReference: reference };
  }

  const [subscription, profile] = await Promise.all([
    loadSubscription(database, payment.subscriptionId),
    database
      .collection<MemberProfileRow>("memberProfiles")
      .findOne({ gymId: GYM_ID, userId: actor.userId }),
  ]);
  const planName = subscription?.planSnapshot.name ?? (await loadPlanName(database, payment));

  return {
    state: "ready",
    receipt: {
      receiptNumber: buildReceiptNumber(payment._id.toHexString(), payment.reference),
      paymentReference: payment.reference,
      providerTransactionId: payment.providerTransactionId ?? null,
      customerName: profile?.fullName?.trim() || actor.name,
      customerEmail: actor.email,
      memberNumber: profile?.memberNumber ?? null,
      planName: planName ?? "Membership plan",
      amountNaira: payment.amountKobo / 100,
      currency: payment.currency,
      transactionDate: isoDate(payment.paidAt) ?? isoDate(payment.verifiedAt) ?? isoDate(payment.createdAt) ?? "",
      paidAt: isoDate(payment.paidAt),
      verifiedAt: isoDate(payment.verifiedAt),
      membershipStartsAt: isoDate(payment.membershipStartsAt) ?? isoDate(subscription?.startsAt),
      membershipExpiresAt: isoDate(payment.membershipExpiresAt) ?? isoDate(subscription?.expiresAt),
      subscriptionStatus: subscription?.status ?? null,
    },
  };
}