import { describe, expect, it, vi, beforeEach } from "vitest";
import { ObjectId, type Db } from "mongodb";
import { getDb } from "@/lib/mongodb";
import {
  getPricingAccountFacts,
  getPricingTierForActor,
  readStudentFlag,
  resolvePricingTier,
} from "./pricing";
import { GYM_ID } from "./identity";

vi.mock("@/lib/mongodb", () => ({ getDb: vi.fn() }));

type Captured = { filter: Record<string, unknown>; options?: unknown };

/**
 * Stands in for the two collections the tier is read from. Every filter is recorded so the tests can
 * prove the lookup stays scoped to this gym and this account, and so an unexpected read is visible
 * rather than silently satisfied.
 */
function fakeDb(rows: { user?: unknown; activatedSubscriptions?: unknown[] } = {}) {
  const calls: Record<string, Captured[]> = { user: [], subscriptions: [] };
  const collection = (name: "user" | "subscriptions") => ({
    findOne: (filter: Record<string, unknown>, options?: unknown) => {
      (calls[name] ??= []).push({ filter, options });
      if (name === "user") return Promise.resolve(rows.user ?? null);
      const activated = rows.activatedSubscriptions ?? [];
      return Promise.resolve(activated.length > 0 ? { _id: activated[0] } : null);
    },
  });
  return { db: { collection } as unknown as Db, calls };
}

function userRow(student: unknown): { _id: ObjectId; student: unknown } {
  return { _id: new ObjectId("665f000000000000000000aa"), student };
}

const USER_ID = "665f000000000000000000aa";

beforeEach(() => vi.mocked(getDb).mockReset());

describe("pricing account facts", () => {
  it("reads only the sign-up declaration and whether a membership was ever paid for", async () => {
    const { db, calls } = fakeDb({ user: userRow(true), activatedSubscriptions: [new ObjectId()] });
    await expect(getPricingAccountFacts(db, USER_ID)).resolves.toEqual({
      student: true,
      hasActivatedSubscription: true,
    });
    expect(calls.user[0]?.options).toEqual({ projection: { student: 1 } });
    expect(calls.subscriptions[0]?.options).toEqual({ projection: { _id: 1 } });
  });

  it("scopes the subscription probe to this gym, this account and an activation that happened", async () => {
    const { db, calls } = fakeDb();
    await getPricingAccountFacts(db, USER_ID);
    expect(calls.subscriptions[0]?.filter).toEqual({
      gymId: GYM_ID,
      memberUserId: USER_ID,
      activatedAt: { $ne: null },
    });
  });

  it("reports an account that was never asked as unclassified rather than as a new member", async () => {
    const { db } = fakeDb({ user: { _id: new ObjectId(USER_ID) } });
    await expect(getPricingAccountFacts(db, USER_ID)).resolves.toEqual({
      student: undefined,
      hasActivatedSubscription: false,
    });
  });

  it("refuses to let a non-boolean stored value buy a discount", async () => {
    for (const stored of ["true", 1, "yes", null]) {
      const { db } = fakeDb({ user: userRow(stored) });
      const facts = await getPricingAccountFacts(db, USER_ID);
      expect(facts.student, String(stored)).toBeUndefined();
    }
  });

  it("reads a legacy string user id as a string and a driver id as an ObjectId", async () => {
    const hex = fakeDb();
    await readStudentFlag(hex.db, USER_ID);
    expect(hex.calls.user[0]?.filter._id).toBeInstanceOf(ObjectId);

    const text = fakeDb();
    await readStudentFlag(text.db, "user_not_an_object_id");
    expect(text.calls.user[0]?.filter._id).toBe("user_not_an_object_id");
  });

  it("fails a flag read closed so an unreadable record cannot discount the till", async () => {
    const failing = {
      collection: () => ({ findOne: () => Promise.reject(new Error("unreachable")) }),
    } as unknown as Db;
    await expect(readStudentFlag(failing, USER_ID)).resolves.toBeUndefined();
  });
});

describe("tier resolution", () => {
  it("scenario 3 — spends the student rate on the first paid membership too", async () => {
    const { db } = fakeDb({ user: userRow(true), activatedSubscriptions: [new ObjectId()] });
    await expect(resolvePricingTier(db, USER_ID)).resolves.toBe("standard");
  });

  it("scenario 1 — gives a student account that has never paid the student rate", async () => {
    const { db } = fakeDb({ user: userRow(true) });
    await expect(resolvePricingTier(db, USER_ID)).resolves.toBe("student");
  });

  it("scenario 2 — gives a fresh non-student account the joining rate", async () => {
    const { db } = fakeDb({ user: userRow(false) });
    await expect(resolvePricingTier(db, USER_ID)).resolves.toBe("new-member");
  });

  it("scenario 4 — spends the joining rate once a membership has been paid for", async () => {
    const { db } = fakeDb({ user: userRow(false), activatedSubscriptions: [new ObjectId()] });
    await expect(resolvePricingTier(db, USER_ID)).resolves.toBe("standard");
  });

  it("keeps list prices for an account with no declaration", async () => {
    // Scenario 6: an account that was never asked is unclassified, not a returning member and not a
    // new one, so it cannot collect a discount it was never offered.
    const { db } = fakeDb({ user: userRow(undefined) });
    await expect(resolvePricingTier(db, USER_ID)).resolves.toBe("standard");
  });

  it("reads a stored false as the answer it is, not as an absent declaration", async () => {
    // This is the only thing that lets a new non-student reach the ten percent rate, so the
    // distinction between `false` and `undefined` has to survive the database read.
    const { db } = fakeDb({ user: userRow(false) });
    await expect(getPricingAccountFacts(db, USER_ID)).resolves.toMatchObject({ student: false });
  });

  it("does not count an unactivated subscription as a paid membership", async () => {
    // The query only matches activatedAt != null, so an initiated or failed checkout leaves the
    // joining discount untouched.
    const { db, calls } = fakeDb({ user: userRow(false) });
    await expect(resolvePricingTier(db, USER_ID)).resolves.toBe("new-member");
    expect(calls.subscriptions[0]?.filter).toHaveProperty("activatedAt");
  });

  it("answers list prices when the read itself fails", async () => {
    const failing = {
      collection: () => {
        throw new Error("collection lookup failed");
      },
    } as unknown as Db;
    await expect(resolvePricingTier(failing, USER_ID)).resolves.toBe("standard");
  });

  it("shows anonymous visitors list prices without touching the database", async () => {
    await expect(resolvePricingTier(undefinedDb(), null)).resolves.toBe("standard");
    await expect(getPricingTierForActor(null)).resolves.toBe("standard");
    expect(getDb).not.toHaveBeenCalled();
  });

  it("resolves a signed-in actor through the live connection", async () => {
    const { db } = fakeDb({ user: userRow(true) });
    vi.mocked(getDb).mockResolvedValue(db);
    await expect(getPricingTierForActor({ userId: USER_ID })).resolves.toBe("student");
    expect(getDb).toHaveBeenCalledTimes(1);
  });
});

function undefinedDb(): Db {
  const collection = () => ({ findOne: () => Promise.reject(new Error("no read expected")) });
  return { collection } as unknown as Db;
}
