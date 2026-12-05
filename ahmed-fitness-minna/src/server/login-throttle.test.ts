import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Db } from "mongodb";
import {
  LOGIN_FAILURE_THRESHOLD,
  LOGIN_MAX_BACKOFF_SECONDS,
  computeLoginBackoffSeconds,
  getLoginRetryAfterSeconds,
  loginIdentifierKey,
  normalizeLoginIdentifier,
  recordLoginFailure,
  recordLoginSuccess,
} from "./login-throttle";

vi.mock("@/lib/database-initialization", () => ({
  ensureDatabaseIndexGroup: vi.fn(),
}));

vi.mock("@/lib/mongodb", () => ({
  getDb: vi.fn(),
}));

type Stored = {
  _id: string;
  failures: number;
  lockedUntil?: Date;
  updatedAt?: Date;
  windowStartedAt?: Date;
  expiresAt?: Date;
};

function createFakeDb(store: Map<string, Stored>) {
  const collection = {
    findOne: vi.fn(async (filter: { _id: string }) => store.get(filter._id) ?? null),
    findOneAndUpdate: vi.fn(
      async (filter: { _id: string }, _update: unknown, options: { upsert?: boolean }) => {
        const existing = store.get(filter._id);
        const next: Stored = {
          _id: filter._id,
          failures: (existing?.failures ?? 0) + 1,
          updatedAt: new Date(),
        };
        store.set(filter._id, next);
        expect(options.upsert).toBe(true);
        return next;
      },
    ),
    updateOne: vi.fn(async (filter: { _id: string }, update: { $set: Stored }) => {
      const existing = store.get(filter._id);
      if (existing) store.set(filter._id, { ...existing, ...update.$set });
      return { acknowledged: true };
    }),
    deleteOne: vi.fn(async (filter: { _id: string }) => {
      store.delete(filter._id);
      return { acknowledged: true };
    }),
  };
  return { db: { collection: vi.fn(() => collection) } as unknown as Db, collection };
}

describe("login identifier normalisation", () => {
  it("trims and lowercases identifiers", () => {
    expect(normalizeLoginIdentifier("  Member@Example.TEST ")).toBe("member@example.test");
  });

  it("stores only a stable, domain-separated HMAC key", () => {
    const key = loginIdentifierKey(" Member@Example.TEST ");
    expect(key).toMatch(/^[0-9a-f]{64}$/);
    expect(key).toBe(loginIdentifierKey("member@example.test"));
    expect(key).not.toContain("member");
    expect(key).not.toContain("@");
    expect(key).not.toBe(loginIdentifierKey("other@example.test"));
  });
});

describe("progressive login backoff", () => {
  it("does not lock before the failure threshold", () => {
    for (let failures = 0; failures < LOGIN_FAILURE_THRESHOLD; failures += 1) {
      expect(computeLoginBackoffSeconds(failures)).toBe(0);
    }
  });

  it("grows exponentially from 30 seconds and caps at 15 minutes", () => {
    expect(computeLoginBackoffSeconds(5)).toBe(30);
    expect(computeLoginBackoffSeconds(6)).toBe(60);
    expect(computeLoginBackoffSeconds(7)).toBe(120);
    expect(computeLoginBackoffSeconds(8)).toBe(240);
    expect(computeLoginBackoffSeconds(9)).toBe(480);
    expect(computeLoginBackoffSeconds(10)).toBe(900);
    expect(computeLoginBackoffSeconds(11)).toBe(900);
    expect(computeLoginBackoffSeconds(10_000)).toBe(LOGIN_MAX_BACKOFF_SECONDS);
  });

  it("ignores non-finite failure counts", () => {
    expect(computeLoginBackoffSeconds(Number.NaN)).toBe(0);
    expect(computeLoginBackoffSeconds(Number.POSITIVE_INFINITY)).toBe(0);
  });
});

describe("login throttle persistence", () => {
  let store: Map<string, Stored>;
  let fake: ReturnType<typeof createFakeDb>;

  beforeEach(() => {
    store = new Map();
    fake = createFakeDb(store);
  });

  it("counts failures and starts a short lock at the threshold", async () => {
    const now = new Date("2026-12-04T10:00:00.000Z");
    for (let i = 1; i < LOGIN_FAILURE_THRESHOLD; i += 1) {
      await expect(recordLoginFailure("member@example.test", fake.db, now)).resolves.toBe(0);
    }
    await expect(recordLoginFailure("member@example.test", fake.db, now)).resolves.toBe(30);

    const key = loginIdentifierKey("member@example.test");
    expect(store.get(key)?.lockedUntil).toEqual(new Date("2026-12-04T10:00:30.000Z"));
  });

  it("reports the remaining lock time and expires it naturally", async () => {
    const now = new Date("2026-12-04T10:00:00.000Z");
    for (let i = 0; i < LOGIN_FAILURE_THRESHOLD; i += 1) {
      await recordLoginFailure("member@example.test", fake.db, now);
    }

    await expect(
      getLoginRetryAfterSeconds("member@example.test", fake.db, new Date("2026-12-04T10:00:10.000Z")),
    ).resolves.toBe(20);
    await expect(
      getLoginRetryAfterSeconds("member@example.test", fake.db, new Date("2026-12-04T10:00:31.000Z")),
    ).resolves.toBe(0);
  });

  it("keeps separate counters per normalised identifier", async () => {
    const now = new Date("2026-12-04T10:00:00.000Z");
    for (let i = 0; i < LOGIN_FAILURE_THRESHOLD; i += 1) {
      await recordLoginFailure("member@example.test", fake.db, now);
    }

    await expect(
      getLoginRetryAfterSeconds("OTHER@example.test", fake.db, now),
    ).resolves.toBe(0);
    await expect(
      getLoginRetryAfterSeconds("member@example.test", fake.db, now),
    ).resolves.toBeGreaterThan(0);
  });

  it("clears the counter after a successful sign-in", async () => {
    const now = new Date("2026-12-04T10:00:00.000Z");
    for (let i = 0; i < LOGIN_FAILURE_THRESHOLD; i += 1) {
      await recordLoginFailure("member@example.test", fake.db, now);
    }

    await recordLoginSuccess("member@example.test", fake.db);

    expect(store.size).toBe(0);
    expect(fake.collection.deleteOne).toHaveBeenCalledWith({
      _id: loginIdentifierKey("member@example.test"),
    });
  });
});
