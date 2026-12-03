import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ObjectId, type Db, type Document as MongoDocument } from "mongodb";

const audit = vi.hoisted(() => ({ writeAuditEntry: vi.fn() }));
const fetchMock = vi.hoisted(() => vi.fn());

vi.mock("@/lib/database-initialization", () => ({
  ensureDatabaseIndexGroup: vi.fn(async () => undefined),
}));

vi.mock("@/server/member-management", async () => {
  const { ObjectId: ObjectIdImpl } = await import("mongodb");
  return {
    ensureMemberProfile: vi.fn(async (userId: string) => ({
      _id: new ObjectIdImpl(),
      userId,
      memberNumber: "AF-0001",
      fullName: "Test Member",
    })),
  };
});

vi.mock("@/server/identity", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/server/identity")>();
  return { ...actual, writeAuditEntry: audit.writeAuditEntry };
});

import type { AuthActor } from "@/lib/authorization";
import { GYM_ID } from "@/server/identity";
import {
  addMembershipDuration,
  cancelMemberSubscription,
  getMemberMembershipData,
  type MembershipPlanRecord,
  type PaymentTransactionRecord,
  type SubscriptionRecord,
} from "@/server/membership-service";
import {
  initializeMemberCheckout,
  processPaystackWebhookEvent,
  verifyMemberPayment,
} from "@/server/membership-payments";

const REF = "AF-0123456789abcdef0123456789abcdef0123";
const AMOUNT_KOBO = 2_500_000;
const IDEMPOTENCY_KEY = "123e4567-e89b-12d3-a456-426614174000";

const actor: AuthActor = {
  userId: "member-self",
  name: "Self Member",
  email: "self@example.com",
  role: "Member",
  permissions: [],
  twoFactorEnabled: true,
};

const successEvent = { event: "charge.success", data: { reference: REF } };

type Cursor = {
  sort(spec: Record<string, 1 | -1>): Cursor;
  limit(count: number): Cursor;
  next(): Promise<MongoDocument | null>;
  toArray(): Promise<MongoDocument[]>;
};

function isOperatorObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  if (value instanceof Date || value instanceof ObjectId) return false;
  return Object.keys(value).some((key) => key.startsWith("$"));
}

function sameValue(left: unknown, right: unknown): boolean {
  if (left instanceof ObjectId && right instanceof ObjectId) return left.equals(right);
  if (left instanceof Date && right instanceof Date) return left.getTime() === right.getTime();
  return left === right;
}

function comparable(value: unknown): number | string | null {
  if (value instanceof Date) return value.getTime();
  if (typeof value === "number" || typeof value === "string") return value;
  return null;
}

function compare(left: unknown, right: unknown): number {
  const a = comparable(left);
  const b = comparable(right);
  if (typeof a === "number" && typeof b === "number") return a - b;
  if (typeof a === "string" && typeof b === "string") return a < b ? -1 : a > b ? 1 : 0;
  return Number.NaN;
}

function matches(document: MongoDocument, filter: MongoDocument): boolean {
  return Object.entries(filter).every(([field, condition]) => {
    const value = document[field];
    if (!isOperatorObject(condition)) return sameValue(value, condition);
    return Object.entries(condition).every(([operator, operand]) => {
      switch (operator) {
        case "$ne":
          return !sameValue(value, operand);
        case "$in":
          return Array.isArray(operand) && operand.some((candidate) => sameValue(value, candidate));
        case "$gt":
          return compare(value, operand) > 0;
        case "$gte":
          return compare(value, operand) >= 0;
        case "$lt":
          return compare(value, operand) < 0;
        case "$lte":
          return compare(value, operand) <= 0;
        default:
          throw new Error(`Unsupported query operator: ${operator}`);
      }
    });
  });
}

function applyUpdate(document: MongoDocument, update: MongoDocument): void {
  if (update.$set && typeof update.$set === "object") {
    for (const [key, value] of Object.entries(update.$set)) document[key] = value;
  }
  if (update.$unset && typeof update.$unset === "object") {
    for (const key of Object.keys(update.$unset)) delete document[key];
  }
}

// Minimal in-memory stand-in for the Mongo collections touched by the payment
// path. It honours filters and conditional updates so the "exactly once"
// transition guards can be exercised, but it does NOT emulate real indexes.
class FakeCollection {
  docs: MongoDocument[] = [];

  async findOne(filter: MongoDocument = {}): Promise<MongoDocument | null> {
    return this.docs.find((document) => matches(document, filter)) ?? null;
  }

  find(filter: MongoDocument = {}): Cursor {
    let rows = this.docs.filter((document) => matches(document, filter));
    const cursor: Cursor = {
      sort(spec) {
        const entry = Object.entries(spec)[0];
        if (entry) {
          const [field, direction] = entry;
          rows = [...rows].sort((a, b) => compare(a[field], b[field]) * direction);
        }
        return cursor;
      },
      limit(count) {
        rows = rows.slice(0, count);
        return cursor;
      },
      async next() {
        return rows[0] ?? null;
      },
      async toArray() {
        return rows;
      },
    };
    return cursor;
  }

  async insertOne(document: MongoDocument) {
    this.docs.push(document);
    return { acknowledged: true, insertedId: document._id };
  }

  async updateOne(filter: MongoDocument, update: MongoDocument) {
    const document = this.docs.find((candidate) => matches(candidate, filter));
    if (!document) return { acknowledged: true, matchedCount: 0, modifiedCount: 0 };
    applyUpdate(document, update);
    return { acknowledged: true, matchedCount: 1, modifiedCount: 1 };
  }

  async updateMany(filter: MongoDocument, update: MongoDocument) {
    const matched = this.docs.filter((document) => matches(document, filter));
    for (const document of matched) applyUpdate(document, update);
    return { acknowledged: true, matchedCount: matched.length, modifiedCount: matched.length };
  }
}

function createDb() {
  const store = new Map<string, FakeCollection>();
  const collection = (name: string) => {
    let existing = store.get(name);
    if (!existing) {
      existing = new FakeCollection();
      store.set(name, existing);
    }
    return existing;
  };
  // The real code runs activation in a MongoDB transaction. This fake reports
  // itself as a replica set and runs the callback inline; rollback semantics
  // are covered by the replica-set integration tests.
  const session = {
    withTransaction: async <T,>(callback: () => Promise<T>): Promise<T> => callback(),
    endSession: async () => undefined,
  };
  const db = {
    collection,
    admin: () => ({ command: async () => ({ setName: "rs0" }) }),
    client: { startSession: () => session },
  } as unknown as Db;
  return { db, collection };
}

function makeSubscription(overrides: Partial<SubscriptionRecord> = {}): SubscriptionRecord {
  const now = new Date("2026-12-01T09:00:00.000Z");
  return {
    _id: new ObjectId(),
    gymId: GYM_ID,
    memberUserId: actor.userId,
    memberProfileId: new ObjectId(),
    planId: new ObjectId(),
    planSnapshot: {
      name: "Monthly Plan",
      description: "",
      priceNaira: 25_000,
      duration: 1,
      durationUnit: "month",
      benefits: ["Gym access"],
      accessRestrictions: {
        allowedWeekdays: [],
        timeWindows: [],
        timezone: "",
        allowedFacilityIds: [],
      },
    },
    paymentReference: REF,
    idempotencyKey: IDEMPOTENCY_KEY,
    status: "pending",
    amountKobo: AMOUNT_KOBO,
    currency: "NGN",
    startsAt: null,
    expiresAt: null,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function makePayment(overrides: Partial<PaymentTransactionRecord> = {}): PaymentTransactionRecord {
  const now = new Date("2026-12-01T09:00:00.000Z");
  return {
    _id: new ObjectId(),
    gymId: GYM_ID,
    memberUserId: actor.userId,
    memberProfileId: new ObjectId(),
    subscriptionId: new ObjectId(),
    planId: new ObjectId(),
    reference: REF,
    idempotencyKey: IDEMPOTENCY_KEY,
    provider: "paystack",
    status: "pending",
    amountKobo: AMOUNT_KOBO,
    currency: "NGN",
    initializationState: "ready",
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function seedPending(
  collection: (name: string) => FakeCollection,
  overrides: {
    payment?: Partial<PaymentTransactionRecord>;
    subscription?: Partial<SubscriptionRecord>;
  } = {},
) {
  const subscription = makeSubscription(overrides.subscription);
  const payment = makePayment({
    subscriptionId: subscription._id,
    planId: subscription.planId,
    memberProfileId: subscription.memberProfileId,
    ...overrides.payment,
  });
  collection("subscriptions").docs.push(subscription);
  collection("paymentTransactions").docs.push(payment);
  return { payment, subscription };
}

type ProviderOverrides = {
  status?: string;
  reference?: string;
  amount?: number;
  currency?: string;
  id?: number;
};

function stubProvider(overrides: ProviderOverrides = {}, httpStatus = 200): void {
  fetchMock.mockImplementation(async () =>
    new Response(
      JSON.stringify({
        status: true,
        data: {
          status: overrides.status ?? "success",
          reference: overrides.reference ?? REF,
          amount: overrides.amount ?? AMOUNT_KOBO,
          currency: overrides.currency ?? "NGN",
          id: overrides.id ?? 987_654_321,
          paid_at: "2026-12-01T10:00:00.000Z",
        },
      }),
      { status: httpStatus, headers: { "content-type": "application/json" } },
    ),
  );
}

function verifiedAudits() {
  return audit.writeAuditEntry.mock.calls.filter(
    ([entry]) => (entry as { action?: string }).action === "membership.payment.verified",
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  fetchMock.mockReset();
  audit.writeAuditEntry.mockReset().mockResolvedValue(undefined);
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("PAYSTACK_SECRET_KEY", "sk_test_fake_secret_key_for_tests");
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("webhook exactly-once activation", () => {
  it("activates once when the same success webhook is delivered twice", async () => {
    const { db, collection } = createDb();
    const { payment, subscription } = seedPending(collection);
    stubProvider();

    await expect(processPaystackWebhookEvent(successEvent, db)).resolves.toBe("processed");
    await expect(processPaystackWebhookEvent(successEvent, db)).resolves.toBe("processed");

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(payment.status).toBe("succeeded");
    expect(subscription.status).toBe("active");
    expect(subscription.startsAt).not.toBeNull();
    expect(subscription.expiresAt).toEqual(
      addMembershipDuration(subscription.startsAt as Date, 1, "month"),
    );
    expect(verifiedAudits()).toHaveLength(1);
  });

  it("activates once when a webhook and a verify arrive at the same time", async () => {
    const { db, collection } = createDb();
    const { payment, subscription } = seedPending(collection);
    stubProvider();

    const [webhookResult, verifyResult] = await Promise.all([
      processPaystackWebhookEvent(successEvent, db),
      verifyMemberPayment(actor, REF, db),
    ]);

    expect(webhookResult).toBe("processed");
    expect(verifyResult.status).toBe("succeeded");
    expect(payment.status).toBe("succeeded");
    expect(subscription.status).toBe("active");
    expect(payment.membershipStartsAt?.getTime()).toBe(subscription.startsAt?.getTime());
    expect(payment.membershipExpiresAt?.getTime()).toBe(subscription.expiresAt?.getTime());
    expect(subscription.expiresAt).toEqual(
      addMembershipDuration(subscription.startsAt as Date, 1, "month"),
    );
    expect(verifiedAudits()).toHaveLength(1);
  });

  it("ignores a webhook whose reference is unknown and never calls the provider", async () => {
    const { db } = createDb();

    const result = await processPaystackWebhookEvent(
      { event: "charge.success", data: { reference: "AF-unknown-reference-0000" } },
      db,
    );

    expect(result).toBe("ignored");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("ignores unhandled event types", async () => {
    const { db } = createDb();

    await expect(processPaystackWebhookEvent({ event: "transfer.success", data: { reference: REF } }, db))
      .resolves.toBe("ignored");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("payment integrity checks", () => {
  it("fails the payment when the provider amount differs", async () => {
    const { db, collection } = createDb();
    const { payment, subscription } = seedPending(collection);
    stubProvider({ amount: AMOUNT_KOBO - 100 });

    await expect(verifyMemberPayment(actor, REF, db)).resolves.toMatchObject({
      status: "failed",
      reference: REF,
    });

    expect(payment.status).toBe("failed");
    expect(payment.failureCode).toBe("verification_mismatch");
    expect(subscription.status).toBe("failed");
    expect(verifiedAudits()).toHaveLength(0);
  });

  it("fails the payment when the provider currency is not NGN", async () => {
    const { db, collection } = createDb();
    const { payment, subscription } = seedPending(collection);
    stubProvider({ currency: "USD" });

    await expect(verifyMemberPayment(actor, REF, db)).resolves.toMatchObject({ status: "failed" });

    expect(payment.status).toBe("failed");
    expect(payment.failureCode).toBe("verification_mismatch");
    expect(subscription.status).toBe("failed");
  });

  it("fails the payment when the provider returns a different reference", async () => {
    const { db, collection } = createDb();
    const { payment, subscription } = seedPending(collection);
    stubProvider({ reference: "AF-ffffffffffffffffffffffffffffffffffff" });

    await expect(verifyMemberPayment(actor, REF, db)).resolves.toMatchObject({ status: "failed" });

    expect(payment.status).toBe("failed");
    expect(payment.failureCode).toBe("verification_mismatch");
    expect(subscription.status).toBe("failed");
  });

  it("rejects verification of a reference that does not exist", async () => {
    const { db } = createDb();

    await expect(verifyMemberPayment(actor, "AF-does-not-exist-0000", db))
      .rejects.toThrow("Payment reference not found.");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each(["failed", "abandoned"] as const)(
    "marks pending records failed for a %s provider status",
    async (providerStatus) => {
      const { db, collection } = createDb();
      const { payment, subscription } = seedPending(collection);
      stubProvider({ status: providerStatus });

      await expect(verifyMemberPayment(actor, REF, db)).resolves.toMatchObject({ status: "failed" });

      expect(payment.status).toBe("failed");
      expect(payment.failureCode).toBe("provider_failed");
      expect(subscription.status).toBe("failed");
    },
  );

  it("keeps records pending for a non-terminal provider status", async () => {
    const { db, collection } = createDb();
    const { payment, subscription } = seedPending(collection);
    stubProvider({ status: "pending" });

    await expect(verifyMemberPayment(actor, REF, db)).resolves.toMatchObject({ status: "pending" });

    expect(payment.status).toBe("pending");
    expect(subscription.status).toBe("pending");
  });

  it("flags a provider success on an already failed payment for review without activating it", async () => {
    const { db, collection } = createDb();
    const { payment, subscription } = seedPending(collection, {
      payment: { status: "failed", failureCode: "provider_failed" },
      subscription: { status: "failed" },
    });
    stubProvider({ status: "success" });

    await expect(verifyMemberPayment(actor, REF, db)).resolves.toMatchObject({ status: "failed" });

    // The provider is consulted so a late success is never ignored...
    expect(fetchMock).toHaveBeenCalledTimes(1);
    // ...but nothing is activated; it is recorded for admin review.
    expect(subscription.status).toBe("failed");
    expect(payment.requiresReview).toBe(true);
    expect(audit.writeAuditEntry).toHaveBeenCalledWith(
      expect.objectContaining({ action: "membership.payment.late-success.detected" }),
      expect.anything(),
      expect.anything(),
    );
  });
});

describe("member ownership isolation", () => {
  it("cannot verify another member's payment", async () => {
    const { db, collection } = createDb();
    seedPending(collection, {
      payment: { memberUserId: "member-other" },
      subscription: { memberUserId: "member-other" },
    });
    stubProvider();

    await expect(verifyMemberPayment(actor, REF, db)).rejects.toThrow("Payment reference not found.");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("cannot cancel another member's subscription", async () => {
    const { db, collection } = createDb();
    const otherSubscription = makeSubscription({
      memberUserId: "member-other",
      status: "active",
      startsAt: new Date("2026-11-01T00:00:00.000Z"),
      expiresAt: new Date("2026-12-31T00:00:00.000Z"),
    });
    collection("subscriptions").docs.push(otherSubscription);

    await expect(cancelMemberSubscription(actor, otherSubscription._id.toHexString(), db))
      .rejects.toThrow("Current subscription not found.");
    expect(otherSubscription.status).toBe("active");
  });

  it("reads only the acting member's payments and subscriptions", async () => {
    const { db, collection } = createDb();
    const ownSubscription = makeSubscription();
    const ownPayment = makePayment({
      subscriptionId: ownSubscription._id,
      memberProfileId: ownSubscription.memberProfileId,
    });
    const otherSubscription = makeSubscription({
      memberUserId: "member-other",
      paymentReference: "AF-other-reference-0000",
    });
    const otherPayment = makePayment({
      subscriptionId: otherSubscription._id,
      memberUserId: "member-other",
      reference: "AF-other-reference-0000",
    });
    collection("subscriptions").docs.push(ownSubscription, otherSubscription);
    collection("paymentTransactions").docs.push(ownPayment, otherPayment);

    const data = await getMemberMembershipData(actor, db);

    expect(data.subscriptions.map((subscription) => subscription.paymentReference)).toEqual([REF]);
    expect(data.payments.map((payment) => payment.reference)).toEqual([REF]);
  });
});

describe("checkout amount is server-derived and idempotent", () => {
  it("charges the published plan price and reuses the same checkout on replay", async () => {
    const { db, collection } = createDb();
    const plan: MembershipPlanRecord = {
      _id: new ObjectId(),
      gymId: GYM_ID,
      status: "published",
      createdBy: "owner",
      name: "Monthly Plan",
      description: "",
      priceNaira: 25_000,
      duration: 1,
      durationUnit: "month",
      benefits: ["Gym access"],
      accessRestrictions: {
        allowedWeekdays: [],
        timeWindows: [],
        timezone: "",
        allowedFacilityIds: [],
      },
      displayOrder: 0,
      createdAt: new Date("2026-11-01T00:00:00.000Z"),
      updatedAt: new Date("2026-11-01T00:00:00.000Z"),
    };
    collection("membershipPlans").docs.push(plan);
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://gym.example");

    fetchMock.mockImplementation(async (_input, init) => {
      const requestBody = JSON.parse(String((init as RequestInit | undefined)?.body));
      return new Response(
        JSON.stringify({
          status: true,
          data: {
            authorization_url: `https://checkout.paystack.com/${requestBody.reference}`,
            reference: requestBody.reference,
          },
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    });

    const input = { planId: plan._id.toHexString(), idempotencyKey: IDEMPOTENCY_KEY };
    const first = await initializeMemberCheckout(actor, input, db);

    expect(first.authorizationUrl).toBe(`https://checkout.paystack.com/${first.reference}`);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const sentBody = JSON.parse(String((fetchMock.mock.calls[0][1] as RequestInit | undefined)?.body));
    expect(sentBody).toMatchObject({
      amount: 25_000 * 100,
      currency: "NGN",
      email: actor.email,
      callback_url: "https://gym.example/membership/return",
    });

    const replay = await initializeMemberCheckout(actor, input, db);
    expect(replay.reference).toBe(first.reference);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

// Note: these tests run against an in-memory stand-in, not MongoDB. They prove
// the application's conditional-update logic, not the real unique indexes
// (reference, idempotencyKey, providerTransactionId) or their behaviour under
// true database concurrency.
