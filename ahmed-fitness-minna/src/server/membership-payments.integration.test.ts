import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { randomBytes } from "node:crypto";
import { MongoClient, ObjectId, type Db } from "mongodb";
import { MongoMemoryReplSet } from "mongodb-memory-server";

import type { AuthActor } from "@/lib/authorization";
import { ensureDatabaseIndexGroup } from "@/lib/database-initialization";
import { priceForTier } from "@/lib/pricing";
import { GYM_ID } from "@/server/identity";
import { resolvePricingTier } from "@/server/pricing";
import {
  initializeMemberCheckout,
  processPaystackWebhookEvent,
  verifyMemberPayment,
} from "@/server/membership-payments";
import {
  addMembershipDuration,
  cancelMemberSubscription,
  checkMembershipAccess,
  getAdminPayments,
  getMemberMembershipData,
} from "@/server/membership-service";

let replSet: MongoMemoryReplSet;
let client: MongoClient;
let dbSeq = 0;
let providerTxId = 10_000;

beforeAll(async () => {
  replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: "wiredTiger" },
    // Keep the on-disk footprint small enough for constrained machines.
    instanceOpts: [{ args: ["--oplogSize", "64"] }],
  });
  client = await MongoClient.connect(replSet.getUri());
}, 180_000);

afterAll(async () => {
  await client?.close();
  await replSet?.stop();
}, 120_000);

const fetchMock = vi.fn();

beforeEach(() => {
  vi.stubEnv("PAYSTACK_SECRET_KEY", "sk_test_integration_secret_key");
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://gym.example");
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

function freshDb(): Db {
  dbSeq += 1;
  return client.db(`money_path_${Date.now()}_${dbSeq}`);
}

function makeReference(): string {
  return `AF-${randomBytes(18).toString("hex")}`;
}

function makeActor(userId: string, role: AuthActor["role"] = "Member"): AuthActor {
  return {
    userId,
    name: "Integration Member",
    email: "member@example.com",
    role,
    permissions: [],
    twoFactorEnabled: true,
  };
}

const planSnapshot = {
  name: "Monthly Plan",
  description: "",
  priceNaira: 25_000,
  duration: 1,
  durationUnit: "month" as const,
  benefits: ["Gym access"],
  accessRestrictions: {
    allowedWeekdays: [] as number[],
    timeWindows: [] as { start: string; end: string }[],
    timezone: "",
    allowedFacilityIds: [] as string[],
  },
};

async function seedMember(db: Db, userId: string): Promise<void> {
  const now = new Date();
  await db.collection("user").insertOne({
    _id: new ObjectId(userId),
    name: "Integration Member",
    email: `${userId.slice(-8)}@example.com`,
    emailVerified: true,
    createdAt: now,
  });
  await db.collection("roleAssignments").insertOne({
    gymId: GYM_ID,
    userId,
    role: "Member",
    permissions: [],
    assignedBy: null,
    assignedAt: now,
    updatedAt: now,
  });
}

async function seedPublishedPlan(db: Db): Promise<ObjectId> {
  const _id = new ObjectId();
  const now = new Date();
  await db.collection("membershipPlans").insertOne({
    _id,
    gymId: GYM_ID,
    status: "published",
    createdBy: "owner",
    ...planSnapshot,
    displayOrder: 0,
    createdAt: now,
    updatedAt: now,
  });
  return _id;
}

async function seedPendingPurchase(db: Db, memberUserId: string, reference: string) {
  const now = new Date();
  const subscriptionId = new ObjectId();
  const planId = new ObjectId();
  const memberProfileId = new ObjectId();
  const amountKobo = planSnapshot.priceNaira * 100;
  const idempotencyKey = new ObjectId().toHexString();
  await db.collection("subscriptions").insertOne({
    _id: subscriptionId,
    gymId: GYM_ID,
    memberUserId,
    memberProfileId,
    planId,
    planSnapshot,
    paymentReference: reference,
    idempotencyKey,
    status: "pending",
    amountKobo,
    currency: "NGN",
    startsAt: null,
    expiresAt: null,
    createdAt: now,
    updatedAt: now,
  });
  const _paymentId = new ObjectId();
  await db.collection("paymentTransactions").insertOne({
    _id: _paymentId,
    gymId: GYM_ID,
    memberUserId,
    memberProfileId,
    subscriptionId,
    planId,
    reference,
    idempotencyKey,
    provider: "paystack",
    status: "pending",
    amountKobo,
    currency: "NGN",
    initializationState: "ready",
    createdAt: now,
    updatedAt: now,
  });
  return { paymentId: _paymentId, subscriptionId, amountKobo };
}

/**
 * A membership period that has already been paid for and activated, which is the only kind a
 * member is allowed to cancel.
 */
async function seedActiveSubscription(
  db: Db,
  memberUserId: string,
  period: { startsAt: Date; expiresAt: Date },
) {
  const now = new Date();
  const subscriptionId = new ObjectId();
  const amountKobo = planSnapshot.priceNaira * 100;
  await db.collection("subscriptions").insertOne({
    _id: subscriptionId,
    gymId: GYM_ID,
    memberUserId,
    memberProfileId: new ObjectId(),
    planId: new ObjectId(),
    planSnapshot,
    paymentReference: makeReference(),
    idempotencyKey: new ObjectId().toHexString(),
    status: "active",
    amountKobo,
    currency: "NGN",
    startsAt: period.startsAt,
    expiresAt: period.expiresAt,
    activatedAt: period.startsAt,
    createdAt: now,
    updatedAt: now,
  });
  return { subscriptionId, amountKobo };
}

function stubVerifyProvider(options: {
  reference: string;
  amount: number;
  status?: string;
  currency?: string;
  barrier?: boolean;
}): void {
  let arrived = 0;
  let release: () => void = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });

  fetchMock.mockImplementation(async () => {
    if (options.barrier) {
      // Hold every caller until both have fetched, forcing the two flows to be
      // inside activation at the same instant.
      arrived += 1;
      if (arrived >= 2) release();
      await gate;
    }
    providerTxId += 1;
    return new Response(
      JSON.stringify({
        status: true,
        data: {
          status: options.status ?? "success",
          reference: options.reference,
          amount: options.amount,
          currency: options.currency ?? "NGN",
          id: providerTxId,
          paid_at: new Date().toISOString(),
        },
      }),
      { status: 200, headers: { "content-type": "application/json" } },
    );
  });
}

function stubInitializeProvider(): void {
  fetchMock.mockImplementation(async (_input, init) => {
    const body = JSON.parse(String((init as RequestInit | undefined)?.body));
    return new Response(
      JSON.stringify({
        status: true,
        data: {
          authorization_url: `https://checkout.paystack.com/${body.reference}`,
          reference: body.reference,
        },
      }),
      { status: 200, headers: { "content-type": "application/json" } },
    );
  });
}

type Fault = {
  collection: string;
  method: "insertOne" | "updateOne";
  match?: (args: unknown[]) => boolean;
};

// Wraps the real Db so a single targeted write can be made to fail while every
// other operation still hits MongoDB.
function faultyDb(db: Db, fault: Fault): Db {
  return {
    collection(name: string) {
      const collection = db.collection(name);
      if (name !== fault.collection) return collection;
      return new Proxy(collection, {
        get(target, property) {
          const value = Reflect.get(target, property, target);
          if (property === fault.method) {
            return async (...args: unknown[]) => {
              if (!fault.match || fault.match(args)) {
                throw new Error(`injected ${fault.method} failure on ${fault.collection}`);
              }
              return Reflect.apply(value as (...a: unknown[]) => unknown, target, args);
            };
          }
          return typeof value === "function" ? value.bind(target) : value;
        },
      });
    },
  } as unknown as Db;
}

async function readState(db: Db, paymentId: ObjectId, subscriptionId: ObjectId) {
  const [payment, subscription, verifiedAudits] = await Promise.all([
    db.collection("paymentTransactions").findOne({ _id: paymentId }),
    db.collection("subscriptions").findOne({ _id: subscriptionId }),
    db.collection("auditLogs").countDocuments({ action: "membership.payment.verified" }),
  ]);
  return { payment, subscription, verifiedAudits };
}

describe("real index guarantees", () => {
  it("creates the unique indexes that enforce the money-path guarantees", async () => {
    const db = freshDb();
    await ensureDatabaseIndexGroup(db, "membership");

    const subscriptionIndexes = await db.collection("subscriptions").listIndexes().toArray();
    const pendingIndex = subscriptionIndexes.find(
      (index) => index.name === "subscriptions_one_pending_per_member",
    );
    expect(pendingIndex).toMatchObject({
      unique: true,
      partialFilterExpression: { status: "pending" },
    });

    const paymentIndexes = await db.collection("paymentTransactions").listIndexes().toArray();
    expect(paymentIndexes.find((i) => i.name === "paymentTransactions_gym_reference_unique")?.unique)
      .toBe(true);
    expect(
      paymentIndexes.find((i) => i.name === "paymentTransactions_member_idempotency_unique")?.unique,
    ).toBe(true);
    expect(
      paymentIndexes.find((i) => i.name === "paymentTransactions_provider_id_unique")?.unique,
    ).toBe(true);
  }, 60_000);
});

describe("real concurrency", () => {
  it("activates exactly once when a webhook and a verify race", async () => {
    const db = freshDb();
    const memberId = new ObjectId().toHexString();
    const reference = makeReference();
    const { paymentId, subscriptionId, amountKobo } = await seedPendingPurchase(
      db,
      memberId,
      reference,
    );
    stubVerifyProvider({ reference, amount: amountKobo, barrier: true });

    const [webhookResult, verifyResult] = await Promise.all([
      processPaystackWebhookEvent({ event: "charge.success", data: { reference } }, db),
      verifyMemberPayment(makeActor(memberId), reference, db),
    ]);

    expect(webhookResult).toBe("processed");
    expect(verifyResult.status).toBe("succeeded");

    const state = await readState(db, paymentId, subscriptionId);
    expect(state.payment?.status).toBe("succeeded");
    expect(state.subscription?.status).toBe("active");
    expect(state.payment?.membershipStartsAt?.getTime()).toBe(
      state.subscription?.startsAt?.getTime(),
    );
    expect(state.payment?.membershipExpiresAt?.getTime()).toBe(
      state.subscription?.expiresAt?.getTime(),
    );
    expect(state.subscription?.expiresAt?.getTime()).toBe(
      addMembershipDuration(state.subscription?.startsAt as Date, 1, "month").getTime(),
    );
    expect(state.verifiedAudits).toBe(1);
  }, 60_000);

  it("stays activated once across repeated webhook deliveries", async () => {
    const db = freshDb();
    const memberId = new ObjectId().toHexString();
    const reference = makeReference();
    const { paymentId, subscriptionId, amountKobo } = await seedPendingPurchase(
      db,
      memberId,
      reference,
    );
    stubVerifyProvider({ reference, amount: amountKobo });

    const event = { event: "charge.success", data: { reference } };
    await expect(processPaystackWebhookEvent(event, db)).resolves.toBe("processed");
    await expect(processPaystackWebhookEvent(event, db)).resolves.toBe("processed");
    await expect(processPaystackWebhookEvent(event, db)).resolves.toBe("processed");

    const state = await readState(db, paymentId, subscriptionId);
    expect(state.payment?.status).toBe("succeeded");
    expect(state.subscription?.status).toBe("active");
    expect(state.verifiedAudits).toBe(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  }, 60_000);

  it("lets only one of two concurrent checkouts start, via the pending unique index", async () => {
    const db = freshDb();
    const memberId = new ObjectId().toHexString();
    await seedMember(db, memberId);
    const planId = await seedPublishedPlan(db);
    stubInitializeProvider();
    const actor = makeActor(memberId);

    const results = await Promise.allSettled([
      initializeMemberCheckout(
        actor,
        { planId: planId.toHexString(), idempotencyKey: "11111111-1111-4111-8111-111111111111" },
        db,
      ),
      initializeMemberCheckout(
        actor,
        { planId: planId.toHexString(), idempotencyKey: "22222222-2222-4222-8222-222222222222" },
        db,
      ),
    ]);

    const fulfilled = results.filter((result) => result.status === "fulfilled");
    const rejected = results.filter((result) => result.status === "rejected");
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect((rejected[0] as PromiseRejectedResult).reason).toBeInstanceOf(Error);
    expect(((rejected[0] as PromiseRejectedResult).reason as Error).message).toMatch(/already pending/i);

    expect(
      await db.collection("subscriptions").countDocuments({ memberUserId: memberId }),
    ).toBe(1);
    expect(
      await db.collection("paymentTransactions").countDocuments({ memberUserId: memberId }),
    ).toBe(1);
  }, 60_000);
});

describe("partial failure during activation", () => {
  const faults: {
    label: string;
    fault: Fault;
    afterPaymentStatus: "pending" | "succeeded";
    afterSubscriptionStatus: "pending" | "active";
    expectedVerifiedAuditsAfterRetry: number;
  }[] = [
    {
      label: "the payment success write",
      fault: {
        collection: "paymentTransactions",
        method: "updateOne",
        match: (args) => (args[0] as { status?: string } | undefined)?.status === "pending",
      },
      afterPaymentStatus: "pending",
      afterSubscriptionStatus: "pending",
      expectedVerifiedAuditsAfterRetry: 1,
    },
    {
      label: "the subscription activation write",
      fault: { collection: "subscriptions", method: "updateOne" },
      afterPaymentStatus: "pending",
      afterSubscriptionStatus: "pending",
      expectedVerifiedAuditsAfterRetry: 1,
    },
    {
      label: "the verified audit write",
      fault: {
        collection: "auditLogs",
        method: "insertOne",
        match: (args) =>
          (args[0] as { action?: string } | undefined)?.action === "membership.payment.verified",
      },
      afterPaymentStatus: "pending",
      afterSubscriptionStatus: "pending",
      expectedVerifiedAuditsAfterRetry: 1,
    },
  ];

  it.each(faults)(
    "recovers after failing $label then retrying",
    async ({
      fault,
      afterPaymentStatus,
      afterSubscriptionStatus,
      expectedVerifiedAuditsAfterRetry,
    }) => {
      const db = freshDb();
      const memberId = new ObjectId().toHexString();
      const reference = makeReference();
      const { paymentId, subscriptionId, amountKobo } = await seedPendingPurchase(
        db,
        memberId,
        reference,
      );
      stubVerifyProvider({ reference, amount: amountKobo });
      const actor = makeActor(memberId);

      await expect(verifyMemberPayment(actor, reference, faultyDb(db, fault))).rejects.toThrow();

      const afterFailure = await readState(db, paymentId, subscriptionId);
      expect(afterFailure.payment?.status).toBe(afterPaymentStatus);
      expect(afterFailure.subscription?.status).toBe(afterSubscriptionStatus);
      expect(afterFailure.verifiedAudits).toBe(0);
      if (afterSubscriptionStatus === "active") {
        await expect(checkMembershipAccess({ memberUserId: memberId }, db)).resolves.toMatchObject({
          eligible: true,
          reason: "active",
        });
      } else {
        // Payment may or may not have committed, but the member is locked out
        // until a retry succeeds.
        await expect(checkMembershipAccess({ memberUserId: memberId }, db)).resolves.toMatchObject({
          eligible: false,
          reason: "not_found",
        });
      }

      const retried = await verifyMemberPayment(actor, reference, db);
      expect(retried.status).toBe("succeeded");

      const finalState = await readState(db, paymentId, subscriptionId);
      expect(finalState.payment?.status).toBe("succeeded");
      expect(finalState.subscription?.status).toBe("active");
      expect(finalState.subscription?.expiresAt?.getTime()).toBe(
        addMembershipDuration(finalState.subscription?.startsAt as Date, 1, "month").getTime(),
      );
      expect(finalState.verifiedAudits).toBe(expectedVerifiedAuditsAfterRetry);
      await expect(checkMembershipAccess({ memberUserId: memberId }, db)).resolves.toMatchObject({
        eligible: true,
        reason: "active",
      });
    },
    60_000,
  );
});

describe("abandoned checkout", () => {
  it("keeps a stale pending purchase blocking the member until it is reconciled", async () => {
    const db = freshDb();
    const memberId = new ObjectId().toHexString();
    await seedMember(db, memberId);
    const planId = await seedPublishedPlan(db);
    stubInitializeProvider();
    const actor = makeActor(memberId);

    await initializeMemberCheckout(
      actor,
      { planId: planId.toHexString(), idempotencyKey: "11111111-1111-4111-8111-111111111111" },
      db,
    );

    // Simulate an abandoned checkout that nobody ever completes or cleans up,
    // aged well past any plausible inactivity window.
    const longAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    await db
      .collection("subscriptions")
      .updateOne({ memberUserId: memberId }, { $set: { createdAt: longAgo, updatedAt: longAgo } });
    await db
      .collection("paymentTransactions")
      .updateOne({ memberUserId: memberId }, { $set: { createdAt: longAgo, updatedAt: longAgo } });

    // There is no time-based expiry: a month-old pending purchase still blocks
    // a brand new checkout.
    await expect(
      initializeMemberCheckout(
        actor,
        { planId: planId.toHexString(), idempotencyKey: "22222222-2222-4222-8222-222222222222" },
        db,
      ),
    ).rejects.toThrow(/already pending/i);

    // The member can see the pending purchase...
    const memberView = await getMemberMembershipData(actor, db);
    expect(memberView.pendingCheckout).not.toBeNull();
    expect(memberView.pendingCheckout?.reference).toBeTruthy();
    // ...and an admin can see it in the payments directory...
    const adminView = await getAdminPayments(
      makeActor("admin-user", "Owner"),
      { status: "pending" },
      db,
    );
    expect(adminView.payments.map((payment) => payment.status)).toContain("pending");
    // ...but neither has a re-verify/reconcile action, and the member cannot
    // cancel a subscription that is still pending.
    const pendingSubscription = memberView.subscriptions.find((entry) => entry.status === "pending");
    expect(pendingSubscription).toBeDefined();
    await expect(
      cancelMemberSubscription(actor, pendingSubscription?.id as string, db),
    ).rejects.toThrow(/Current subscription not found/i);

    // Only marking the stale purchase failed (what a reconciliation would do)
    // releases the member to pay again.
    await db
      .collection("subscriptions")
      .updateOne({ memberUserId: memberId, status: "pending" }, { $set: { status: "failed" } });
    await db
      .collection("paymentTransactions")
      .updateOne({ memberUserId: memberId, status: "pending" }, { $set: { status: "failed" } });

    const retriedCheckout = await initializeMemberCheckout(
      actor,
      { planId: planId.toHexString(), idempotencyKey: "33333333-3333-4333-8333-333333333333" },
      db,
    );
    expect(retriedCheckout.status).toBe("pending");
    expect(retriedCheckout.authorizationUrl).toContain("checkout.paystack.com");
  }, 60_000);
});

describe("membership cancellation", () => {
  const DAY_MS = 86_400_000;

  function dayOffset(days: number): Date {
    return new Date(Date.now() + days * DAY_MS);
  }

  it("keeps paid access until expiry when a member cancels a renewal", async () => {
    const db = freshDb();
    const memberId = new ObjectId().toHexString();
    await seedMember(db, memberId);
    const expiresAt = dayOffset(20);
    const { subscriptionId } = await seedActiveSubscription(db, memberId, {
      startsAt: dayOffset(-10),
      expiresAt,
    });
    const actor = makeActor(memberId);

    await cancelMemberSubscription(actor, subscriptionId.toHexString(), db);

    const stored = await db.collection("subscriptions").findOne({ _id: subscriptionId });
    expect(stored?.status).toBe("cancelled");
    expect(stored?.cancelledAt).toBeInstanceOf(Date);
    // Cancelling stops the membership continuing; it does not cut short what was paid for.
    expect(stored?.cancellationEffectiveAt?.getTime()).toBe(expiresAt.getTime());

    const view = await getMemberMembershipData(actor, db);
    expect(
      view.subscriptions.find((entry) => entry.id === subscriptionId.toHexString()),
    ).toMatchObject({
      status: "cancelled",
      cancellationEffectiveAt: expiresAt.toISOString(),
    });
  }, 60_000);

  it("refuses to cancel a membership whose paid period has already ended", async () => {
    const db = freshDb();
    const memberId = new ObjectId().toHexString();
    await seedMember(db, memberId);
    const { subscriptionId } = await seedActiveSubscription(db, memberId, {
      startsAt: dayOffset(-40),
      expiresAt: dayOffset(-10),
    });

    await expect(
      cancelMemberSubscription(makeActor(memberId), subscriptionId.toHexString(), db),
    ).rejects.toThrow(/only a current subscription/i);
  }, 60_000);

  it("cannot cancel the same renewal twice", async () => {
    const db = freshDb();
    const memberId = new ObjectId().toHexString();
    await seedMember(db, memberId);
    const { subscriptionId } = await seedActiveSubscription(db, memberId, {
      startsAt: dayOffset(-10),
      expiresAt: dayOffset(20),
    });
    const actor = makeActor(memberId);
    const id = subscriptionId.toHexString();

    await cancelMemberSubscription(actor, id, db);

    await expect(cancelMemberSubscription(actor, id, db)).rejects.toThrow(
      /Current subscription not found/i,
    );
  }, 60_000);

  it("cannot cancel another member's membership", async () => {
    const db = freshDb();
    const memberId = new ObjectId().toHexString();
    const otherMemberId = new ObjectId().toHexString();
    await seedMember(db, memberId);
    await seedMember(db, otherMemberId);
    const { subscriptionId } = await seedActiveSubscription(db, otherMemberId, {
      startsAt: dayOffset(-10),
      expiresAt: dayOffset(20),
    });

    await expect(
      cancelMemberSubscription(makeActor(memberId), subscriptionId.toHexString(), db),
    ).rejects.toThrow(/Current subscription not found/i);

    const stored = await db.collection("subscriptions").findOne({ _id: subscriptionId });
    expect(stored?.status).toBe("active");
  }, 60_000);
});

describe("late success", () => {
  async function markPurchaseFailed(db: Db, paymentId: ObjectId, subscriptionId: ObjectId) {
    await db
      .collection("paymentTransactions")
      .updateOne({ _id: paymentId }, { $set: { status: "failed", failureCode: "provider_failed" } });
    await db
      .collection("subscriptions")
      .updateOne({ _id: subscriptionId }, { $set: { status: "failed" } });
  }

  async function seedActiveSubscription(db: Db, memberUserId: string): Promise<ObjectId> {
    const now = new Date();
    const _id = new ObjectId();
    await db.collection("subscriptions").insertOne({
      _id,
      gymId: GYM_ID,
      memberUserId,
      memberProfileId: new ObjectId(),
      planId: new ObjectId(),
      planSnapshot,
      paymentReference: makeReference(),
      idempotencyKey: new ObjectId().toHexString(),
      status: "active",
      amountKobo: planSnapshot.priceNaira * 100,
      currency: "NGN",
      startsAt: new Date(now.getTime() - 24 * 60 * 60 * 1000),
      expiresAt: new Date(now.getTime() + 20 * 24 * 60 * 60 * 1000),
      activatedAt: now,
      createdAt: now,
      updatedAt: now,
    });
    return _id;
  }

  it("records a provider success for a failed payment for review and grants no access", async () => {
    const db = freshDb();
    const memberId = new ObjectId().toHexString();
    await seedMember(db, memberId);
    const reference = makeReference();
    const { paymentId, subscriptionId, amountKobo } = await seedPendingPurchase(
      db,
      memberId,
      reference,
    );
    await markPurchaseFailed(db, paymentId, subscriptionId);
    // Paystack later reports the charge actually succeeded.
    stubVerifyProvider({ reference, amount: amountKobo });

    const result = await verifyMemberPayment(makeActor(memberId), reference, db);

    expect(result.status).toBe("failed");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const payment = await db.collection("paymentTransactions").findOne({ _id: paymentId });
    expect(payment?.status).toBe("failed");
    expect(payment?.requiresReview).toBe(true);
    expect(payment?.lateSuccessDetectedAt).toBeInstanceOf(Date);
    expect(payment?.lateSuccessReferenceMatched).toBe(true);
    expect(
      await db
        .collection("auditLogs")
        .countDocuments({ action: "membership.payment.late-success.detected" }),
    ).toBe(1);
    const subscription = await db.collection("subscriptions").findOne({ _id: subscriptionId });
    expect(subscription?.status).toBe("failed");
    await expect(checkMembershipAccess({ memberUserId: memberId }, db)).resolves.toMatchObject({
      eligible: false,
      reason: "not_found",
    });

    // The review flag surfaces in the admin payments directory.
    const adminView = await getAdminPayments(makeActor("admin-user", "Owner"), { status: "all" }, db);
    expect(adminView.payments.find((entry) => entry.reference === reference)).toMatchObject({
      status: "failed",
      requiresReview: true,
    });
  }, 60_000);

  it("does not disturb an existing active subscription or create a second one", async () => {
    const db = freshDb();
    const memberId = new ObjectId().toHexString();
    await seedMember(db, memberId);
    const activeSubscriptionId = await seedActiveSubscription(db, memberId);
    const reference = makeReference();
    const { paymentId, subscriptionId, amountKobo } = await seedPendingPurchase(
      db,
      memberId,
      reference,
    );
    await markPurchaseFailed(db, paymentId, subscriptionId);
    stubVerifyProvider({ reference, amount: amountKobo });

    await expect(verifyMemberPayment(makeActor(memberId), reference, db)).resolves.toMatchObject({
      status: "failed",
    });

    const activeSubscriptions = await db
      .collection("subscriptions")
      .find({ memberUserId: memberId, status: "active" })
      .toArray();
    expect(activeSubscriptions).toHaveLength(1);
    expect(activeSubscriptions[0]?._id.toHexString()).toBe(activeSubscriptionId.toHexString());
    await expect(checkMembershipAccess({ memberUserId: memberId }, db)).resolves.toMatchObject({
      eligible: true,
      reason: "active",
    });
  }, 60_000);

  it("records a late success delivered again by webhook", async () => {
    const db = freshDb();
    const memberId = new ObjectId().toHexString();
    const reference = makeReference();
    const { paymentId, subscriptionId, amountKobo } = await seedPendingPurchase(
      db,
      memberId,
      reference,
    );
    await markPurchaseFailed(db, paymentId, subscriptionId);
    stubVerifyProvider({ reference, amount: amountKobo });

    await expect(
      processPaystackWebhookEvent({ event: "charge.success", data: { reference } }, db),
    ).resolves.toBe("processed");

    const payment = await db.collection("paymentTransactions").findOne({ _id: paymentId });
    expect(payment?.status).toBe("failed");
    expect(payment?.requiresReview).toBe(true);
    expect(
      await db
        .collection("auditLogs")
        .countDocuments({ action: "membership.payment.late-success.detected" }),
    ).toBe(1);
  }, 60_000);
});

describe("transaction capability", () => {
  function transactionalDocuments(now: Date) {
    const memberId = new ObjectId().toHexString();
    const reference = makeReference();
    const subscriptionId = new ObjectId();
    const planId = new ObjectId();
    return {
      subscription: {
        _id: subscriptionId,
        gymId: GYM_ID,
        memberUserId: memberId,
        memberProfileId: new ObjectId(),
        planId,
        planSnapshot,
        paymentReference: reference,
        idempotencyKey: new ObjectId().toHexString(),
        status: "pending",
        amountKobo: planSnapshot.priceNaira * 100,
        currency: "NGN",
        startsAt: null,
        expiresAt: null,
        createdAt: now,
        updatedAt: now,
      },
      payment: {
        _id: new ObjectId(),
        gymId: GYM_ID,
        memberUserId: memberId,
        memberProfileId: new ObjectId(),
        subscriptionId,
        planId,
        reference,
        idempotencyKey: new ObjectId().toHexString(),
        provider: "paystack",
        status: "pending",
        amountKobo: planSnapshot.priceNaira * 100,
        currency: "NGN",
        createdAt: now,
        updatedAt: now,
      },
      audit: {
        gymId: GYM_ID,
        actorUserId: memberId,
        targetUserId: memberId,
        action: "membership.payment.verified",
        occurredAt: now,
        changedSections: ["payment:succeeded", "subscription:active"],
      },
    };
  }

  it("commits payment, subscription and audit atomically", async () => {
    const db = freshDb();
    await ensureDatabaseIndexGroup(db, "membership");
    const { subscription, payment, audit } = transactionalDocuments(new Date());
    const session = client.startSession();
    try {
      await session.withTransaction(async () => {
        await db.collection("subscriptions").insertOne(subscription, { session });
        await db.collection("paymentTransactions").insertOne(payment, { session });
        await db.collection("auditLogs").insertOne(audit, { session });
      });
    } finally {
      await session.endSession();
    }
    expect(await db.collection("subscriptions").countDocuments()).toBe(1);
    expect(await db.collection("paymentTransactions").countDocuments()).toBe(1);
    expect(await db.collection("auditLogs").countDocuments()).toBe(1);
  }, 60_000);

  it("rolls back payment and audit when the subscription write fails", async () => {
    const db = freshDb();
    await ensureDatabaseIndexGroup(db, "membership");
    const { subscription, payment, audit } = transactionalDocuments(new Date());
    const session = client.startSession();
    try {
      await expect(
        session.withTransaction(async () => {
          await db.collection("paymentTransactions").insertOne(payment, { session });
          await db.collection("auditLogs").insertOne(audit, { session });
          // A duplicate key on the unique pending index aborts the transaction.
          await db.collection("subscriptions").insertOne(subscription, { session });
          await db.collection("subscriptions").insertOne(subscription, { session });
        }),
      ).rejects.toThrow();
    } finally {
      await session.endSession();
    }
    expect(await db.collection("subscriptions").countDocuments()).toBe(0);
    expect(await db.collection("paymentTransactions").countDocuments()).toBe(0);
    expect(await db.collection("auditLogs").countDocuments()).toBe(0);
  }, 60_000);
});

/**
 * The registration discount has to survive the whole money path: the same tier the marketing cards
 * show is the amount Paystack is asked for, and nothing in the request may influence it.
 */
describe("registration discount at checkout", () => {
  async function startCheckout(db: Db, memberId: string, planId: ObjectId, key: string, extra = {}) {
    stubInitializeProvider();
    return initializeMemberCheckout(
      makeActor(memberId),
      { planId: planId.toHexString(), idempotencyKey: key, ...extra },
      db,
    );
  }

  function storedPayment(db: Db, memberId: string, idempotencyKey?: string) {
    return db
      .collection("paymentTransactions")
      .findOne(idempotencyKey ? { memberUserId: memberId, idempotencyKey } : { memberUserId: memberId });
  }

  function storedSubscription(db: Db, memberId: string, idempotencyKey?: string) {
    return db
      .collection("subscriptions")
      .findOne(idempotencyKey ? { memberUserId: memberId, idempotencyKey } : { memberUserId: memberId });
  }

  async function declareStudent(db: Db, memberId: string, student: boolean): Promise<void> {
    await db
      .collection("user")
      .updateOne({ _id: new ObjectId(memberId) }, { $set: { student } });
  }

  it("charges a student account the student rate and records the rate it used", async () => {
    const db = freshDb();
    const memberId = new ObjectId().toHexString();
    await seedMember(db, memberId);
    await declareStudent(db, memberId, true);
    const planId = await seedPublishedPlan(db);

    await startCheckout(db, memberId, planId, "33333333-3333-4333-8333-333333333333");

    const payment = await storedPayment(db, memberId);
    expect(payment?.amountKobo).toBe(2_000_000);
    expect(payment?.currency).toBe("NGN");

    const subscription = await storedSubscription(db, memberId);
    expect(subscription?.planSnapshot).toMatchObject({
      priceNaira: 20_000,
      basePriceNaira: 25_000,
      pricingTier: "student",
      discountPercent: 20,
    });
    // The snapshot price and the charged amount can never disagree, because one derives from the other.
    expect(subscription?.amountKobo).toBe(subscription?.planSnapshot.priceNaira * 100);
  }, 60_000);

  it("charges a fresh non-student account the joining rate", async () => {
    const db = freshDb();
    const memberId = new ObjectId().toHexString();
    await seedMember(db, memberId);
    await declareStudent(db, memberId, false);
    const planId = await seedPublishedPlan(db);

    await startCheckout(db, memberId, planId, "44444444-4444-4444-8444-444444444444");

    expect((await storedPayment(db, memberId))?.amountKobo).toBe(2_250_000);
    expect((await storedSubscription(db, memberId))?.planSnapshot).toMatchObject({
      pricingTier: "new-member",
      discountPercent: 10,
    });
  }, 60_000);

  it("spends the joining rate after the first activated membership", async () => {
    const db = freshDb();
    const memberId = new ObjectId().toHexString();
    await seedMember(db, memberId);
    await declareStudent(db, memberId, false);
    const now = new Date();
    await db.collection("subscriptions").insertOne({
      gymId: GYM_ID,
      memberUserId: memberId,
      memberProfileId: new ObjectId(),
      planId: new ObjectId(),
      planSnapshot,
      paymentReference: makeReference(),
      idempotencyKey: "55555555-5555-4555-8555-555555555555",
      status: "active",
      amountKobo: 2_500_000,
      currency: "NGN",
      startsAt: now,
      expiresAt: new Date(now.getTime() + 40 * 86_400_000),
      activatedAt: now,
      createdAt: now,
      updatedAt: now,
    });
    const planId = await seedPublishedPlan(db);

    await startCheckout(db, memberId, planId, "66666666-6666-4666-8666-666666666666");

    // Logging in again must not re-mint a discount, so this is the list price.
    const paid = await storedPayment(db, memberId, "66666666-6666-4666-8666-666666666666");
    expect(paid?.amountKobo).toBe(2_500_000);
    const renewed = await storedSubscription(db, memberId, "66666666-6666-4666-8666-666666666666");
    expect(renewed?.planSnapshot).toMatchObject({
      pricingTier: "standard",
      discountPercent: 0,
    });
  }, 60_000);

  it("refuses a price or percentage submitted with the checkout request", async () => {
    const db = freshDb();
    const memberId = new ObjectId().toHexString();
    await seedMember(db, memberId);
    await declareStudent(db, memberId, false);
    const planId = await seedPublishedPlan(db);

    // The checkout schema is strict, so a body cannot even carry a rate — let alone set one.
    await expect(
      startCheckout(db, memberId, planId, "77777777-7777-4777-8777-777777777777", {
        priceNaira: 1,
        discountPercent: 95,
        pricingTier: "student",
      }),
    ).rejects.toThrow(/Unrecognized keys/);
    expect(await storedPayment(db, memberId)).toBeNull();
  }, 60_000);

  it("shows the member workspace the price the checkout actually charged", async () => {
    const db = freshDb();
    const memberId = new ObjectId().toHexString();
    await seedMember(db, memberId);
    await declareStudent(db, memberId, true);
    const planId = await seedPublishedPlan(db);

    const membership = await getMemberMembershipData(makeActor(memberId), db);
    const card = membership.plans.find((entry) => entry.id === planId.toHexString());
    expect(card).toMatchObject({ priceNaira: 20_000, basePriceNaira: 25_000, discountPercent: 20 });

    await startCheckout(db, memberId, planId, "88888888-8888-4888-8888-888888888888");
    const payment = await storedPayment(db, memberId);
    expect(payment?.amountKobo).toBe((card?.priceNaira ?? 0) * 100);
  }, 60_000);

  it("scenario 3 — charges a returning student the list price for the next membership", async () => {
    const db = freshDb();
    const memberId = new ObjectId().toHexString();
    await seedMember(db, memberId);
    await declareStudent(db, memberId, true);
    const now = new Date();
    await db.collection("subscriptions").insertOne({
      gymId: GYM_ID,
      memberUserId: memberId,
      memberProfileId: new ObjectId(),
      planId: new ObjectId(),
      planSnapshot,
      paymentReference: makeReference(),
      idempotencyKey: "99999999-9999-4999-8999-999999999991",
      status: "expired",
      amountKobo: 2_000_000,
      currency: "NGN",
      startsAt: new Date(now.getTime() - 90 * 86_400_000),
      expiresAt: new Date(now.getTime() - 86_400_000),
      activatedAt: new Date(now.getTime() - 90 * 86_400_000),
      createdAt: now,
      updatedAt: now,
    });
    const planId = await seedPublishedPlan(db);

    await startCheckout(db, memberId, planId, "99999999-9999-4999-8999-999999999992");

    const paid = await storedPayment(db, memberId, "99999999-9999-4999-8999-999999999992");
    expect(paid?.amountKobo).toBe(2_500_000);
    const renewed = await storedSubscription(db, memberId, "99999999-9999-4999-8999-999999999992");
    expect(renewed?.planSnapshot).toMatchObject({
      pricingTier: "standard",
      discountPercent: 0,
      basePriceNaira: 25_000,
    });
  }, 60_000);

  it("scenario 8 — charges exactly the price the public cards resolve for the same account", async () => {
    // `/pricing` and `/join` show `priceForTier(publishedPrice, resolvePricingTier(db, userId))`. This
    // runs that same pair against a real database and compares it to what Paystack is asked for.
    const cases = [
      { student: true, amountKobo: 2_000_000, tier: "student", key: "aaaaaaaa-aaaa-4aaa-8aaa-0000000000e1" },
      {
        student: false,
        amountKobo: 2_250_000,
        tier: "new-member",
        key: "aaaaaaaa-aaaa-4aaa-8aaa-0000000000e2",
      },
    ] as const;

    for (const testCase of cases) {
      const db = freshDb();
      const memberId = new ObjectId().toHexString();
      await seedMember(db, memberId);
      await declareStudent(db, memberId, testCase.student);
      const planId = await seedPublishedPlan(db);

      const tier = await resolvePricingTier(db, memberId);
      expect(tier).toBe(testCase.tier);
      const displayed = priceForTier(25_000, tier).priceNaira;

      await startCheckout(db, memberId, planId, testCase.key);
      const payment = await storedPayment(db, memberId, testCase.key);
      expect(displayed * 100).toBe(testCase.amountKobo);
      expect(payment?.amountKobo).toBe(displayed * 100);
    }
  }, 60_000);
});
