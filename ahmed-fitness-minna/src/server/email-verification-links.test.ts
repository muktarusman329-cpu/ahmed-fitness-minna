import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Db } from "mongodb";
import { EMAIL_VERIFICATION_TTL_SECONDS } from "@/lib/auth-config";

vi.mock("@/lib/database-initialization", () => ({
  ensureDatabaseIndexGroup: vi.fn(),
}));

vi.mock("@/lib/mongodb", () => ({
  getDb: vi.fn(),
}));

const { getDb } = await import("@/lib/mongodb");
const { claimEmailVerificationLink } = await import("@/server/email-verification-links");

type Inserted = { _id: string; consumedAt: Date; expiresAt: Date };

function fakeDb(options: { existing?: Set<string>; error?: unknown } = {}) {
  const inserted: Inserted[] = [];
  const existing = options.existing ?? new Set<string>();
  const insertOne = vi.fn(async (doc: Inserted) => {
    if (options.error !== undefined) throw options.error;
    if (existing.has(doc._id)) {
      throw Object.assign(new Error("duplicate key"), { code: 11000 });
    }
    existing.add(doc._id);
    inserted.push(doc);
    return { acknowledged: true, insertedId: doc._id };
  });
  const db = { collection: vi.fn(() => ({ insertOne })) } as unknown as Db;
  return { db, insertOne, inserted };
}

describe("email verification link claiming", () => {
  beforeEach(() => {
    vi.mocked(getDb).mockReset();
    process.env.BETTER_AUTH_SECRET = "unit-test-link-secret";
  });

  it("accepts the first presentation of a token", async () => {
    const { db, inserted } = fakeDb();
    vi.mocked(getDb).mockResolvedValue(db);
    await expect(claimEmailVerificationLink("token-one")).resolves.toBe(true);
    expect(inserted).toHaveLength(1);
  });

  it("refuses a replay of the same token", async () => {
    const { db } = fakeDb();
    vi.mocked(getDb).mockResolvedValue(db);
    expect(await claimEmailVerificationLink("token-one")).toBe(true);
    expect(await claimEmailVerificationLink("token-one")).toBe(false);
  });

  it("keeps distinct tokens independent", async () => {
    const { db } = fakeDb();
    vi.mocked(getDb).mockResolvedValue(db);
    expect(await claimEmailVerificationLink("token-one")).toBe(true);
    expect(await claimEmailVerificationLink("token-two")).toBe(true);
  });

  it("never stores the token itself", async () => {
    const token = "eyJhbGciOiJIUzI1NiJ9.super-secret-payload.signature";
    const { db, inserted } = fakeDb();
    vi.mocked(getDb).mockResolvedValue(db);
    await claimEmailVerificationLink(token);
    const record = inserted[0];
    expect(record._id).not.toContain(token);
    expect(record._id).toMatch(/^[a-f0-9]{64}$/);
    expect(JSON.stringify(record)).not.toContain("super-secret-payload");
  });

  it("outlives the token so a replay cannot outrun the record", async () => {
    const { db, inserted } = fakeDb();
    vi.mocked(getDb).mockResolvedValue(db);
    await claimEmailVerificationLink("token-one");
    const { consumedAt, expiresAt } = inserted[0];
    expect(expiresAt.getTime()).toBeGreaterThan(
      consumedAt.getTime() + EMAIL_VERIFICATION_TTL_SECONDS * 1000,
    );
  });

  it("fails closed when the store is unreachable", async () => {
    const { db } = fakeDb({ error: new Error("database unavailable") });
    vi.mocked(getDb).mockResolvedValue(db);
    await expect(claimEmailVerificationLink("token-one")).rejects.toThrow(
      "database unavailable",
    );
  });
});
