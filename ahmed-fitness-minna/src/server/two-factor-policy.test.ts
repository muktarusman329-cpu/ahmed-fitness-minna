import { beforeEach, describe, expect, it, vi } from "vitest";
import { createHmac } from "node:crypto";
import type { Db } from "mongodb";

vi.mock("@/lib/mongodb", () => ({
  getDb: vi.fn(),
}));

const { getDb } = await import("@/lib/mongodb");
const {
  canUseEmailOtp,
  hashEmailOtp,
  resolveSecondFactorMethod,
  resolveTwoFactorChallengeUserId,
} = await import("@/server/two-factor-policy");

function fakeDb(row: Record<string, unknown> | null) {
  const findOne = vi.fn(async (filter: Record<string, unknown>) =>
    Object.keys(filter).length > 0 ? row : null,
  );
  const collection = vi.fn(() => ({ findOne }));
  return { db: { collection } as unknown as Db, collection, findOne };
}

describe("email code eligibility", () => {
  it("offers codes to ordinary accounts only", () => {
    expect(canUseEmailOtp("Member")).toBe(true);
    expect(canUseEmailOtp("Trainer")).toBe(true);
    expect(canUseEmailOtp("Reception")).toBe(true);
    expect(canUseEmailOtp("Owner")).toBe(false);
    expect(canUseEmailOtp("Administrator")).toBe(false);
  });

  it("refuses an unknown role instead of defaulting to email codes", () => {
    expect(canUseEmailOtp(undefined)).toBe(false);
    expect(canUseEmailOtp(null)).toBe(false);
  });
});

describe("email code storage", () => {
  const secret = "unit-test-signing-secret";

  beforeEach(() => {
    process.env.BETTER_AUTH_SECRET = secret;
  });

  it("is deterministic so the library can compare a fresh digest", async () => {
    expect(await hashEmailOtp("123456")).toEqual(await hashEmailOtp("123456"));
    expect(await hashEmailOtp("123456")).not.toEqual(await hashEmailOtp("123457"));
  });

  it("never holds the code, even reversed", async () => {
    const stored = await hashEmailOtp("123456");
    expect(stored).not.toContain("123456");
    expect(stored).not.toContain("654321");
    expect(stored.length).toBeGreaterThan(32);
  });

  it("is keyed, so a stolen digest column is not a list of codes", async () => {
    const withSecret = await hashEmailOtp("123456");
    process.env.BETTER_AUTH_SECRET = "another-unit-test-secret";
    const withOtherSecret = await hashEmailOtp("123456");
    expect(withSecret).not.toEqual(withOtherSecret);
    expect(withSecret).not.toEqual(
      createHmac("sha256", "unkeyed").update("123456").digest("base64url"),
    );
  });
});

describe("second factor method resolution", () => {
  beforeEach(() => {
    vi.mocked(getDb).mockReset();
  });

  it("reports no method without an enrolment and never reads the database", async () => {
    expect(await resolveSecondFactorMethod("user-1", false)).toBeNull();
    expect(getDb).not.toHaveBeenCalled();
  });

  it("reads an authenticator enrolment from its own row", async () => {
    const { db } = fakeDb({ verified: true });
    expect(await resolveSecondFactorMethod("user-1", true, db)).toBe("totp");
  });

  it("treats an unverified authenticator row as an email-code enrolment", async () => {
    const { db } = fakeDb({ verified: false });
    expect(await resolveSecondFactorMethod("user-1", true, db)).toBe("otp");
  });

  it("treats a missing row as an email-code enrolment", async () => {
    const { db } = fakeDb(null);
    expect(await resolveSecondFactorMethod("user-1", true, db)).toBe("otp");
  });

  it("looks up both string and ObjectId user references", async () => {
    const hexId = "507f1f77bcf86cd799439011";
    const { db, findOne } = fakeDb(null);
    await resolveSecondFactorMethod(hexId, true, db);
    const filter = vi.mocked(findOne).mock.calls[0][0] as { userId: { $in: unknown[] } };
    expect(filter.userId.$in).toEqual([hexId, expect.anything()]);

    const stringDb = fakeDb(null);
    await resolveSecondFactorMethod("custom-id", true, stringDb.db);
    expect(vi.mocked(stringDb.findOne).mock.calls[0][0]).toEqual({ userId: "custom-id" });
  });
});

describe("pending challenge identification", () => {
  const secret = "unit-test-signing-secret";

  beforeEach(() => {
    process.env.BETTER_AUTH_SECRET = secret;
    vi.mocked(getDb).mockReset();
  });

  function headersWithCookie(value: string | null) {
    return new Headers(value ? { cookie: value } : {});
  }

  function signedCookie(identifier: string) {
    const signature = createHmac("sha256", secret).update(identifier).digest("base64");
    return `_AB.two_factor=${identifier}.${signature}`;
  }

  it("returns null without a challenge cookie", async () => {
    expect(await resolveTwoFactorChallengeUserId(headersWithCookie(null))).toBeNull();
    expect(await resolveTwoFactorChallengeUserId(headersWithCookie("_AB.two_factor="))).toBeNull();
    expect(getDb).not.toHaveBeenCalled();
  });

  it("returns null for a cookie that was not signed by this app", async () => {
    const forged = "_AB.two_factor=2fa-randomsuffix." + "A".repeat(43) + "=";
    expect(await resolveTwoFactorChallengeUserId(headersWithCookie(forged))).toBeNull();
    expect(getDb).not.toHaveBeenCalled();
  });

  it("returns null when the challenge record is missing or already expired", async () => {
    const cookie = signedCookie("2fa-abcdef");
    const missing = fakeDb(null);
    vi.mocked(getDb).mockResolvedValue(missing.db);
    expect(await resolveTwoFactorChallengeUserId(headersWithCookie(cookie))).toBeNull();

    const expired = fakeDb({
      value: "user-1",
      expiresAt: new Date(Date.now() - 1_000),
    });
    vi.mocked(getDb).mockResolvedValue(expired.db);
    expect(await resolveTwoFactorChallengeUserId(headersWithCookie(cookie))).toBeNull();
  });

  it("reads the subject from a live challenge record", async () => {
    const db = fakeDb({ value: "user-1", expiresAt: new Date(Date.now() + 60_000) });
    vi.mocked(getDb).mockResolvedValue(db.db);
    expect(
      await resolveTwoFactorChallengeUserId(headersWithCookie(signedCookie("2fa-abcdef"))),
    ).toBe("user-1");

    const filter = vi.mocked(db.findOne).mock.calls[0][0] as { identifier: string };
    expect(filter.identifier).not.toContain("2fa-abcdef");
    expect(filter.identifier).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });

  it("ignores an unrelated cookie that merely mentions two_factor", async () => {
    const db = fakeDb({ value: "user-1", expiresAt: new Date(Date.now() + 60_000) });
    vi.mocked(getDb).mockResolvedValue(db.db);
    const unrelated = new Headers({ cookie: "two_factor_preference=yes" });
    expect(await resolveTwoFactorChallengeUserId(unrelated)).toBeNull();
  });
});
