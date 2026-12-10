import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createHmac } from "node:crypto";
import { MongoClient, ObjectId, type Db } from "mongodb";
import { MongoMemoryReplSet } from "mongodb-memory-server";

import { ensureDatabaseIndexGroup } from "@/lib/database-initialization";
import { GYM_ID } from "@/server/identity";
import { checkMembershipAccess } from "@/server/membership-service";

// Wrap the real getDb so one targeted write can be made to fail while every
// other operation (and the route itself) runs unchanged.
const dbState = vi.hoisted(() => ({ wrap: null as null | ((db: unknown) => unknown) }));

vi.mock("@/lib/mongodb", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/mongodb")>();
  return {
    ...actual,
    getDb: async () => {
      const db = await actual.getDb();
      return dbState.wrap ? (dbState.wrap(db) as Db) : db;
    },
  };
});

import { POST } from "./route";

const SECRET = "sk_test_webhook_integration_secret";

let replSet: MongoMemoryReplSet;
let client: MongoClient;
let dbSeq = 0;
let providerTxId = 20_000;

const fetchMock = vi.fn();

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

beforeEach(() => {
  vi.stubEnv("PAYSTACK_SECRET_KEY", SECRET);
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://gym.example");
  vi.stubEnv("MONGODB_URI", replSet.getUri());
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
  dbState.wrap = null;
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

function useFreshDb(): Db {
  dbSeq += 1;
  const name = `webhook_route_${Date.now()}_${dbSeq}`;
  vi.stubEnv("MONGODB_DB", name);
  return client.db(name);
}

function sign(body: string): string {
  return createHmac("sha512", SECRET).update(body, "utf8").digest("hex");
}

function webhookRequest(body: string): Request {
  return new Request("http://localhost/api/payments/paystack/webhook", {
    method: "POST",
    headers: { "content-type": "application/json", "x-paystack-signature": sign(body) },
    body,
  });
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

async function seedPendingPurchase(db: Db, memberUserId: string, reference: string) {
  const now = new Date();
  const subscriptionId = new ObjectId();
  const paymentId = new ObjectId();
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
  await db.collection("paymentTransactions").insertOne({
    _id: paymentId,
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
  return { paymentId, subscriptionId, amountKobo };
}

function stubVerifyProvider(reference: string, amount: number): void {
  fetchMock.mockImplementation(async () => {
    providerTxId += 1;
    return new Response(
      JSON.stringify({
        status: true,
        data: {
          status: "success",
          reference,
          amount,
          currency: "NGN",
          id: providerTxId,
          paid_at: new Date().toISOString(),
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

function chargeEvent(reference: string) {
  return JSON.stringify({ event: "charge.success", data: { reference } });
}

describe("POST /api/payments/paystack/webhook with the real service", { timeout: 20_000 }, () => {
  it("answers 503 when the payment write fails, then heals on the next delivery", async () => {
    const db = useFreshDb();
    const memberId = new ObjectId().toHexString();
    const reference = `AF-${new ObjectId().toHexString()}`;
    const { paymentId, subscriptionId, amountKobo } = await seedPendingPurchase(
      db,
      memberId,
      reference,
    );
    await ensureDatabaseIndexGroup(db, "membership");
    stubVerifyProvider(reference, amountKobo);
    const body = chargeEvent(reference);

    dbState.wrap = (real) =>
      faultyDb(real as Db, {
        collection: "paymentTransactions",
        method: "updateOne",
        match: (args) => (args[0] as { status?: string } | undefined)?.status === "pending",
      });

    const first = await POST(webhookRequest(body));
    const firstPayload = (await first.json()) as { ok?: boolean; message?: string };
    expect(first.status).toBe(503);
    expect(firstPayload.ok).toBe(false);
    expect(JSON.stringify(firstPayload)).not.toContain("injected");

    const afterFailure = await readState(db, paymentId, subscriptionId);
    expect(afterFailure.payment?.status).toBe("pending");
    expect(afterFailure.subscription?.status).toBe("pending");
    expect(afterFailure.verifiedAudits).toBe(0);
    await expect(checkMembershipAccess({ memberUserId: memberId }, db)).resolves.toMatchObject({
      eligible: false,
      reason: "not_found",
    });

    // Paystack retries the same signed event. No fault this time.
    dbState.wrap = null;
    const retry = await POST(webhookRequest(body));
    expect(retry.status).toBe(200);

    const finalState = await readState(db, paymentId, subscriptionId);
    expect(finalState.payment?.status).toBe("succeeded");
    expect(finalState.subscription?.status).toBe("active");
    expect(finalState.verifiedAudits).toBe(1);
    await expect(checkMembershipAccess({ memberUserId: memberId }, db)).resolves.toMatchObject({
      eligible: true,
      reason: "active",
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  }, 60_000);

  it("answers 503 after the payment is captured but activation fails, then heals on retry", async () => {
    const db = useFreshDb();
    const memberId = new ObjectId().toHexString();
    const reference = `AF-${new ObjectId().toHexString()}`;
    const { paymentId, subscriptionId, amountKobo } = await seedPendingPurchase(
      db,
      memberId,
      reference,
    );
    await ensureDatabaseIndexGroup(db, "membership");
    stubVerifyProvider(reference, amountKobo);
    const body = chargeEvent(reference);

    dbState.wrap = (real) =>
      faultyDb(real as Db, { collection: "subscriptions", method: "updateOne" });

    const first = await POST(webhookRequest(body));
    expect(first.status).toBe(503);

    // The activation transaction rolled back completely: nothing is
    // half-saved, and the endpoint reports 503 so Paystack retries.
    const afterFailure = await readState(db, paymentId, subscriptionId);
    expect(afterFailure.payment?.status).toBe("pending");
    expect(afterFailure.subscription?.status).toBe("pending");
    expect(afterFailure.verifiedAudits).toBe(0);
    await expect(checkMembershipAccess({ memberUserId: memberId }, db)).resolves.toMatchObject({
      eligible: false,
      reason: "not_found",
    });

    dbState.wrap = null;
    const retry = await POST(webhookRequest(body));
    expect(retry.status).toBe(200);

    const finalState = await readState(db, paymentId, subscriptionId);
    expect(finalState.payment?.status).toBe("succeeded");
    expect(finalState.subscription?.status).toBe("active");
    expect(finalState.verifiedAudits).toBe(1);
    await expect(checkMembershipAccess({ memberUserId: memberId }, db)).resolves.toMatchObject({
      eligible: true,
      reason: "active",
    });
  }, 60_000);

  it("acks a duplicate delivery with 200 without charging activation twice", async () => {
    const db = useFreshDb();
    const memberId = new ObjectId().toHexString();
    const reference = `AF-${new ObjectId().toHexString()}`;
    const { paymentId, subscriptionId, amountKobo } = await seedPendingPurchase(
      db,
      memberId,
      reference,
    );
    await ensureDatabaseIndexGroup(db, "membership");
    stubVerifyProvider(reference, amountKobo);
    const body = chargeEvent(reference);

    expect((await POST(webhookRequest(body))).status).toBe(200);
    expect((await POST(webhookRequest(body))).status).toBe(200);

    const state = await readState(db, paymentId, subscriptionId);
    expect(state.subscription?.status).toBe("active");
    expect(state.verifiedAudits).toBe(1);
  }, 60_000);
});
