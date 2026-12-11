import { describe, expect, it } from "vitest";
import { ObjectId, type Db } from "mongodb";
import type { AuthActor } from "@/lib/authorization";
import {
  buildReceiptNumber,
  resolveMemberReceipt,
} from "@/server/payment-receipts";
import { GYM_ID } from "@/server/identity";
import type {
  MembershipPlanRecord,
  PaymentTransactionRecord,
  SubscriptionRecord,
} from "@/server/membership-service";

const GYM = GYM_ID;
const NOW = new Date("2026-03-12T14:04:05.000Z");

const member: AuthActor = {
  userId: "member-self",
  name: "Sign In Name",
  email: "member@example.test",
  role: "Member",
  permissions: [],
  twoFactorEnabled: true,
};

type Filters = Record<string, unknown>[];

/**
 * A read-only stand-in for the driver. It records every filter so the tests can prove the
 * receipt lookup is scoped to the signed-in member, and it fails loudly if the service ever
 * tries to write — a receipt is a view over an already-verified transaction, not a record.
 */
function fakeDb(collections: Record<string, unknown[]>) {
  const filters: Record<string, Filters> = {};
  const writes: string[] = [];

  const collection = (name: string) => ({
    findOne: (filter: Record<string, unknown>) => {
      (filters[name] ??= []).push(filter);
      const docs = collections[name] ?? [];
      return (
        docs.find((doc) =>
          Object.entries(filter).every(([key, value]) => {
            const stored = (doc as Record<string, unknown>)[key];
            if (stored instanceof ObjectId || value instanceof ObjectId) {
              const storedId = stored instanceof ObjectId ? stored.toHexString() : null;
              const filterId = value instanceof ObjectId ? value.toHexString() : null;
              return storedId !== null && storedId === filterId;
            }
            return stored === value;
          }),
        ) ?? null
      );
    },
    insertOne: () => refuse("insertOne"),
    updateOne: () => refuse("updateOne"),
    updateMany: () => refuse("updateMany"),
    deleteOne: () => refuse("deleteOne"),
    deleteMany: () => refuse("deleteMany"),
    bulkWrite: () => refuse("bulkWrite"),
  });

  function refuse(operation: string): never {
    writes.push(operation);
    throw new Error(`A receipt read must not write: ${operation}`);
  }

  const db = { collection } as unknown as Db;
  return { db, filters, writes };
}

function payment(overrides: Partial<PaymentTransactionRecord> = {}): PaymentTransactionRecord {
  return {
    _id: new ObjectId("665f000000000000000000aa"),
    gymId: GYM,
    memberUserId: member.userId,
    memberProfileId: new ObjectId("665f000000000000000000bb"),
    subscriptionId: new ObjectId("665f000000000000000000cc"),
    planId: new ObjectId("665f000000000000000000dd"),
    reference: "AF-0123abc456def789",
    idempotencyKey: "key-1",
    provider: "paystack",
    status: "succeeded",
    amountKobo: 2_500_000,
    currency: "NGN",
    providerTransactionId: "9876543210",
    paidAt: NOW,
    verifiedAt: new Date("2026-03-12T14:06:00.000Z"),
    membershipStartsAt: new Date("2026-03-12T00:00:00.000Z"),
    membershipExpiresAt: new Date("2026-04-12T00:00:00.000Z"),
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

function subscription(overrides: Partial<SubscriptionRecord> = {}): SubscriptionRecord {
  return {
    _id: new ObjectId("665f000000000000000000cc"),
    gymId: GYM,
    memberUserId: member.userId,
    memberProfileId: new ObjectId("665f000000000000000000bb"),
    planId: new ObjectId("665f000000000000000000dd"),
    planSnapshot: {
      name: "Monthly Plan",
      description: "",
      priceNaira: 25_000,
      duration: 1,
      durationUnit: "month",
      benefits: [],
      accessRestrictions: {
        allowedWeekdays: [],
        timeWindows: [],
        timezone: "",
        allowedFacilityIds: [],
      },
    },
    paymentReference: "AF-0123abc456def789",
    idempotencyKey: "key-1",
    status: "active",
    amountKobo: 2_500_000,
    currency: "NGN",
    startsAt: new Date("2026-03-12T00:00:00.000Z"),
    expiresAt: new Date("2026-04-12T00:00:00.000Z"),
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

const profileRow = {
  gymId: GYM,
  userId: member.userId,
  memberNumber: "AF-000123",
  fullName: "Ahmed Muhammad",
};

const REFERENCE = "AF-0123abc456def789";

describe("resolveMemberReceipt", () => {
  it("issues a receipt for a verified transaction owned by the member", async () => {
    const { db, writes } = fakeDb({
      paymentTransactions: [payment()],
      subscriptions: [subscription()],
      memberProfiles: [profileRow],
    });

    const result = await resolveMemberReceipt(member, REFERENCE, db);

    expect(result.state).toBe("ready");
    if (result.state !== "ready") return;
    expect(result.receipt).toMatchObject({
      paymentReference: REFERENCE,
      providerTransactionId: "9876543210",
      customerName: "Ahmed Muhammad",
      customerEmail: "member@example.test",
      memberNumber: "AF-000123",
      planName: "Monthly Plan",
      amountNaira: 25_000,
      currency: "NGN",
      subscriptionStatus: "active",
    });
    expect(result.receipt.receiptNumber).toMatch(/^AF-RCP-[0-9A-F]{12}$/);
    expect(result.receipt.transactionDate).toBe(NOW.toISOString());
    expect(result.receipt.verifiedAt).toBe("2026-03-12T14:06:00.000Z");
    expect(result.receipt.membershipStartsAt).toBe("2026-03-12T00:00:00.000Z");
    expect(result.receipt.membershipExpiresAt).toBe("2026-04-12T00:00:00.000Z");
    expect(writes).toEqual([]);
  });

  it("scopes the payment lookup to this gym and the signed-in member", async () => {
    const { db, filters } = fakeDb({
      paymentTransactions: [payment({ memberUserId: "another-member" })],
      subscriptions: [subscription()],
    });

    const result = await resolveMemberReceipt(member, REFERENCE, db);

    expect(result.state).toBe("unavailable");
    expect(filters.paymentTransactions).toEqual([
      { gymId: GYM, reference: REFERENCE, memberUserId: member.userId },
    ]);
  });

  it("returns unavailable when the reference belongs to nobody in this gym", async () => {
    const { db } = fakeDb({ paymentTransactions: [] });
    const result = await resolveMemberReceipt(member, "AF-missing", db);
    expect(result).toEqual({ state: "unavailable", paymentReference: "AF-missing" });
  });

  it("refuses to issue a receipt for a pending payment", async () => {
    const { db, writes } = fakeDb({
      paymentTransactions: [payment({ status: "pending", paidAt: undefined })],
    });
    const result = await resolveMemberReceipt(member, REFERENCE, db);
    expect(result).toEqual({ state: "unverified", paymentStatus: "pending", paymentReference: REFERENCE });
    expect(writes).toEqual([]);
  });

  it("refuses to issue a receipt for a failed payment", async () => {
    const { db } = fakeDb({
      paymentTransactions: [
        payment({
          status: "failed",
          failureCode: "provider_failed",
          paidAt: undefined,
          verifiedAt: undefined,
        }),
      ],
    });
    const result = await resolveMemberReceipt(member, REFERENCE, db);
    expect(result.state).toBe("unverified");
    if (result.state === "unverified") expect(result.paymentStatus).toBe("failed");
  });

  it("refuses a receipt to a non-member", async () => {
    const { db } = fakeDb({ paymentTransactions: [payment()] });
    await expect(
      resolveMemberReceipt({ ...member, role: "Reception" }, REFERENCE, db),
    ).rejects.toThrow("Member access is required.");
  });

  it("falls back to the plan record when the subscription row is gone", async () => {
    const plan = {
      _id: new ObjectId("665f000000000000000000dd"),
      gymId: GYM,
      name: "Quarterly Plan",
      status: "published",
    } as unknown as MembershipPlanRecord;
    const { db } = fakeDb({
      paymentTransactions: [payment()],
      subscriptions: [],
      membershipPlans: [plan],
      memberProfiles: [],
    });

    const result = await resolveMemberReceipt(member, REFERENCE, db);

    expect(result.state).toBe("ready");
    if (result.state !== "ready") return;
    expect(result.receipt.planName).toBe("Quarterly Plan");
    expect(result.receipt.customerName).toBe("Sign In Name");
    expect(result.receipt.memberNumber).toBeNull();
    expect(result.receipt.subscriptionStatus).toBeNull();
  });

  it("takes membership dates from the subscription when the payment row lacks them", async () => {
    const { db } = fakeDb({
      paymentTransactions: [
        payment({ membershipStartsAt: undefined, membershipExpiresAt: undefined }),
      ],
      subscriptions: [subscription()],
      memberProfiles: [],
    });

    const result = await resolveMemberReceipt(member, REFERENCE, db);

    expect(result.state).toBe("ready");
    if (result.state !== "ready") return;
    expect(result.receipt.membershipStartsAt).toBe("2026-03-12T00:00:00.000Z");
    expect(result.receipt.membershipExpiresAt).toBe("2026-04-12T00:00:00.000Z");
  });
});

describe("buildReceiptNumber", () => {
  it("is stable for one transaction and distinct across transactions", () => {
    const first = buildReceiptNumber("665f000000000000000000aa", "AF-one");
    const repeat = buildReceiptNumber("665f000000000000000000aa", "AF-one");
    const otherReference = buildReceiptNumber("665f000000000000000000aa", "AF-two");
    const otherPayment = buildReceiptNumber("665f000000000000000000bb", "AF-one");

    expect(first).toBe(repeat);
    expect(first).not.toBe(otherReference);
    expect(first).not.toBe(otherPayment);
    expect(first).toMatch(/^AF-RCP-[0-9A-F]{12}$/);
  });

  it("carries no member identity in the identifier", () => {
    expect(buildReceiptNumber("665f000000000000000000aa", "AF-one")).not.toContain(member.userId);
  });
});