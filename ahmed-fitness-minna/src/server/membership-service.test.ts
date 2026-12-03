import { describe, expect, it, vi } from "vitest";
import { createHmac } from "node:crypto";
import { ObjectId, type Db } from "mongodb";
import {
  addMembershipDuration,
  calculateSubscriptionStart,
  checkMembershipAccess,
  getMemberPaymentHistoryForAdmin,
  getPublishedMembershipPlans,
  matchesMembershipRestrictions,
  type SubscriptionRecord,
} from "./membership-service";
import { isValidPaystackSignature } from "./membership-payments";
import { checkoutRequestSchema, membershipPlanInputSchema, paymentQuerySchema } from "@/config/membership-schema";
import type { AuthActor } from "@/lib/authorization";
import { GYM_ID } from "./identity";

vi.mock("@/lib/database-initialization", () => ({
  ensureDatabaseIndexGroup: vi.fn().mockResolvedValue(undefined),
}));

function createAccessRecord(
  status: SubscriptionRecord["status"],
  startsAt: Date | null,
  expiresAt: Date | null,
  cancellationEffectiveAt?: Date,
): SubscriptionRecord {
  const now = new Date("2026-12-01T10:00:00.000Z");
  return {
    _id: new ObjectId(),
    gymId: GYM_ID,
    memberUserId: "member-test",
    memberProfileId: new ObjectId(),
    planId: new ObjectId(),
    planSnapshot: {
      name: "Test plan",
      description: "",
      priceNaira: 100,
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
    paymentReference: "test-reference",
    idempotencyKey: "test-idempotency",
    status,
    amountKobo: 10000,
    currency: "NGN",
    startsAt,
    expiresAt,
    ...(cancellationEffectiveAt ? { cancellationEffectiveAt } : {}),
    createdAt: now,
    updatedAt: now,
  };
}

function createAccessDb(record: SubscriptionRecord | null): Db {
  const cursor = {
    sort: vi.fn().mockReturnThis(),
    limit: vi.fn().mockReturnThis(),
    toArray: vi.fn().mockResolvedValue(record ? [record] : []),
  };
  const subscriptions = {
    updateMany: vi.fn().mockResolvedValue({ modifiedCount: 0 }),
    find: vi.fn().mockReturnValue(cursor),
  };
  return {
    collection: vi.fn((name: string) => {
      if (name !== "subscriptions") throw new Error(`Unexpected collection: ${name}`);
      return subscriptions;
    }),
  } as unknown as Db;
}

describe("membership duration and renewal", () => {
  it("adds whole calendar months with end-of-month clamping", () => {
    expect(addMembershipDuration(new Date("2026-01-31T10:00:00.000Z"), 1, "month").toISOString())
      .toBe("2026-02-28T10:00:00.000Z");
  });

  it("adds calendar years including leap-year behavior", () => {
    expect(addMembershipDuration(new Date("2024-02-29T10:00:00.000Z"), 1, "year").toISOString())
      .toBe("2025-02-28T10:00:00.000Z");
  });

  it("starts renewal at existing expiry rather than before it", () => {
    const verified = new Date("2026-11-10T10:00:00.000Z");
    const expiry = new Date("2026-12-10T10:00:00.000Z");
    expect(calculateSubscriptionStart(verified, expiry)).toEqual(expiry);
    expect(calculateSubscriptionStart(verified, null)).toEqual(verified);
  });

  it("does not silently extend a duplicate renewal period", () => {
    const first = calculateSubscriptionStart(
      new Date("2026-11-10T10:00:00.000Z"),
      null,
    );
    const renewal = addMembershipDuration(first, 1, "month");
    expect(calculateSubscriptionStart(first, renewal)).toEqual(renewal);
  });
});

describe("public membership catalog", () => {
  it("queries only published plans", async () => {
    const cursor = {
      sort: vi.fn().mockReturnThis(),
      toArray: vi.fn().mockResolvedValue([]),
    };
    const planCollection = {
      createIndex: vi.fn().mockResolvedValue("index"),
      find: vi.fn().mockReturnValue(cursor),
    };
    const db = {
      collection: vi.fn(() => planCollection),
    } as unknown as Db;

    await getPublishedMembershipPlans(db);

    expect(planCollection.find).toHaveBeenCalledWith(
      expect.objectContaining({ status: "published" }),
    );
    expect(cursor.sort).toHaveBeenCalledWith({ displayOrder: 1, createdAt: 1 });
  });
});

describe("membership access restrictions", () => {
  it("allows unrestricted access", () => {
    expect(matchesMembershipRestrictions({
      allowedWeekdays: [],
      timeWindows: [],
      timezone: "",
      allowedFacilityIds: [],
    }, new Date("2026-12-01T10:00:00.000Z"))).toBe(true);
  });

  it("rejects disallowed facility and weekday/time restrictions", () => {
    const restrictions = {
      allowedWeekdays: [1],
      timeWindows: [{ start: "08:00", end: "10:00" }],
      timezone: "Africa/Lagos",
      allowedFacilityIds: ["main"],
    };
    expect(matchesMembershipRestrictions(restrictions, new Date("2026-12-01T08:30:00.000Z"), "other")).toBe(false);
    expect(matchesMembershipRestrictions(restrictions, new Date("2026-12-01T08:30:00.000Z"), "main")).toBe(false);
  });

  it("allows a matching weekday, time window and facility", () => {
    expect(matchesMembershipRestrictions({
      allowedWeekdays: [1],
      timeWindows: [{ start: "08:00", end: "10:00" }],
      timezone: "Africa/Lagos",
      allowedFacilityIds: ["main"],
    }, new Date("2026-11-30T08:30:00.000Z"), "main")).toBe(true);
  });
});

describe("membership entrance eligibility", () => {
  const at = new Date("2026-12-01T10:00:00.000Z");
  const startsAt = new Date("2026-11-01T00:00:00.000Z");
  const expiresAt = new Date("2026-12-31T23:59:59.000Z");

  it("allows an active subscription inside its date range", async () => {
    await expect(
      checkMembershipAccess(
        { memberUserId: "member-test", at },
        createAccessDb(createAccessRecord("active", startsAt, expiresAt)),
      ),
    ).resolves.toMatchObject({ eligible: true, reason: "active" });
  });

  it.each([
    ["expired", createAccessRecord("active", startsAt, new Date("2026-11-30T23:59:59.000Z")), "expired"],
    ["pending", createAccessRecord("pending", null, null), "not_found"],
    ["suspended", createAccessRecord("suspended", startsAt, expiresAt), "suspended"],
    [
      "cancelled",
      createAccessRecord("cancelled", startsAt, expiresAt, new Date("2026-11-30T00:00:00.000Z")),
      "cancelled",
    ],
    [
      "future-starting",
      createAccessRecord("active", new Date("2026-12-02T00:00:00.000Z"), expiresAt),
      "not_started",
    ],
  ] as const)("denies %s subscriptions", async (_state, record, reason) => {
    await expect(
      checkMembershipAccess({ memberUserId: "member-test", at }, createAccessDb(record)),
    ).resolves.toMatchObject({ eligible: false, reason });
  });
});

describe("membership input validation", () => {
  it("requires valid plan values and rejects invalid restrictions", () => {
    expect(membershipPlanInputSchema.safeParse({
      name: "Monthly",
      description: "",
      priceNaira: 0,
      duration: 1,
      durationUnit: "month",
      benefits: [],
      accessRestrictions: {
        allowedWeekdays: [],
        timeWindows: [],
        timezone: "",
        allowedFacilityIds: [],
      },
      displayOrder: 0,
    }).success).toBe(false);

    expect(membershipPlanInputSchema.safeParse({
      name: "Monthly",
      description: "",
      priceNaira: 25000,
      duration: 1,
      durationUnit: "month",
      benefits: ["Gym access"],
      accessRestrictions: {
        allowedWeekdays: [],
        timeWindows: [{ start: "18:00", end: "06:00" }],
        timezone: "Africa/Lagos",
        allowedFacilityIds: [],
      },
      displayOrder: 0,
    }).success).toBe(false);
  });

  it("accepts valid checkout keys and rejects invalid date ranges", () => {
    expect(checkoutRequestSchema.safeParse({
      planId: "507f1f77bcf86cd799439011",
      idempotencyKey: "123e4567-e89b-12d3-a456-426614174000",
    }).success).toBe(true);
    expect(paymentQuerySchema.safeParse({
      q: "",
      status: "all",
      from: "2026-12-10",
      to: "2026-12-01",
      page: 1,
      pageSize: 25,
    }).success).toBe(false);
  });
});

describe("Paystack webhook signatures", () => {
  it("accepts an exact HMAC SHA-512 signature and rejects modifications", () => {
    const secret = "test-secret";
    const body = '{"event":"charge.success","data":{"reference":"AF-123"}}';
    const signature = createHmac("sha512", secret).update(body, "utf8").digest("hex");
    expect(isValidPaystackSignature(body, signature, secret)).toBe(true);
    expect(isValidPaystackSignature(`${body} `, signature, secret)).toBe(false);
  });
});

describe("member payment history for administrators", () => {
  const owner: AuthActor = {
    userId: "owner-1",
    name: "Owner One",
    email: "owner@example.test",
    role: "Owner",
    permissions: [],
    twoFactorEnabled: true,
  };

  const administratorWithoutPayments: AuthActor = {
    ...owner,
    role: "Administrator",
    twoFactorEnabled: true,
  };

  function createPaymentsDb(records: Array<Record<string, unknown>>) {
    const cursor = {
      sort: vi.fn().mockReturnThis(),
      limit: vi.fn().mockReturnThis(),
      toArray: vi.fn().mockResolvedValue(records),
    };
    const find = vi.fn(() => cursor);
    const db = {
      collection: vi.fn(() => ({ find })),
    } as unknown as Db;
    return { db, find, cursor };
  }

  it("reads only the requested member's payments with existing payment permission", async () => {
    const { db, find, cursor } = createPaymentsDb([
      {
        _id: new ObjectId("507f1f77bcf86cd799439011"),
        gymId: GYM_ID,
        memberUserId: "member-1",
        reference: "AF-100",
        status: "succeeded",
        amountKobo: 2500000,
        currency: "NGN",
        provider: "paystack",
        paidAt: new Date("2026-12-01T10:00:00.000Z"),
        createdAt: new Date("2026-12-01T09:59:00.000Z"),
        requiresReview: true,
        lateSuccessDetectedAt: new Date("2026-12-01T11:00:00.000Z"),
      },
    ]);

    const result = await getMemberPaymentHistoryForAdmin(owner, "member-1", db);

    expect(find).toHaveBeenCalledWith({ gymId: GYM_ID, memberUserId: "member-1" });
    expect(cursor.limit).toHaveBeenCalledWith(50);
    expect(result).toEqual([
      {
        id: "507f1f77bcf86cd799439011",
        reference: "AF-100",
        status: "succeeded",
        amountNaira: 25000,
        currency: "NGN",
        provider: "paystack",
        paidAt: "2026-12-01T10:00:00.000Z",
        createdAt: "2026-12-01T09:59:00.000Z",
        requiresReview: true,
        lateSuccessDetectedAt: "2026-12-01T11:00:00.000Z",
      },
    ]);
  });

  it("rejects administrators without payments:read and non-administrator roles", async () => {
    const { db } = createPaymentsDb([]);

    await expect(
      getMemberPaymentHistoryForAdmin(administratorWithoutPayments, "member-1", db),
    ).rejects.toThrow("You do not have permission to manage memberships.");
    await expect(
      getMemberPaymentHistoryForAdmin({ ...owner, role: "Trainer" }, "member-1", db),
    ).rejects.toThrow("You do not have permission to manage memberships.");
  });
});
