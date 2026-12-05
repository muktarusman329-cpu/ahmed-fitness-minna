import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ObjectId } from "mongodb";
import {
  NEWSLETTER_CONFIRM_TOKEN_TTL_MS,
  hashNewsletterConfirmationToken,
} from "@/lib/newsletter";
import { GYM_ID } from "@/server/identity";
import {
  confirmNewsletterSubscription,
  subscribeToNewsletter,
} from "./newsletter";

type Stored = {
  _id: ObjectId | { toString(): string };
  gymId: string;
  email: string;
  status: "pending" | "active" | "unsubscribed";
  consentAt: Date;
  source: string;
  createdAt: Date;
  updatedAt: Date;
  confirmationTokenHash?: string;
  confirmationExpiresAt?: Date;
  confirmedAt?: Date;
  unsubscribedAt?: Date;
};

const state = vi.hoisted(() => ({
  records: [] as Stored[],
  sendEmail: vi.fn(),
}));

vi.mock("@/lib/database-initialization", () => ({
  ensureDatabaseIndexGroup: vi.fn(),
}));
vi.mock("@/lib/auth-url", () => ({
  getAuthBaseURL: () => "https://gym.example.test",
}));
vi.mock("@/lib/auth-email", () => ({
  sendAuthEmail: state.sendEmail,
}));
vi.mock("@/lib/mongodb", () => ({
  getDb: vi.fn(async () => ({
    collection: () => ({
      findOne: async (filter: { gymId: string; email: string }) =>
        state.records.find((row) => row.gymId === filter.gymId && row.email === filter.email) ??
        null,
      insertOne: async (doc: Stored) => {
        if (state.records.some((row) => row.email === doc.email && row.gymId === doc.gymId)) {
          throw Object.assign(new Error("duplicate"), { code: 11000 });
        }
        state.records.push(doc);
        return { acknowledged: true };
      },
      updateOne: async (
        filter: {
          _id?: ObjectId | { toString(): string };
          gymId?: string;
          email?: string;
          status?: Stored["status"];
        },
        update: { $set?: Partial<Stored>; $unset?: Record<string, ""> },
      ) => {
        const row = state.records.find(
          (entry) =>
            (filter._id === undefined || entry._id === filter._id) &&
            (filter.gymId === undefined || entry.gymId === filter.gymId) &&
            (filter.email === undefined || entry.email === filter.email) &&
            (filter.status === undefined || entry.status === filter.status),
        );
        if (!row) return { modifiedCount: 0 };
        Object.assign(row, update.$set ?? {});
        for (const key of Object.keys(update.$unset ?? {})) {
          delete (row as Record<string, unknown>)[key];
        }
        return { modifiedCount: 1 };
      },
      findOneAndUpdate: async (
        filter: {
          gymId: string;
          status: Stored["status"];
          confirmationTokenHash: string;
          confirmationExpiresAt: { $gt: Date };
        },
        update: { $set?: Partial<Stored>; $unset?: Record<string, ""> },
      ) => {
        const row = state.records.find(
          (entry) =>
            entry.gymId === filter.gymId &&
            entry.status === filter.status &&
            entry.confirmationTokenHash === filter.confirmationTokenHash &&
            entry.confirmationExpiresAt instanceof Date &&
            entry.confirmationExpiresAt > filter.confirmationExpiresAt.$gt,
        );
        if (!row) return null;
        Object.assign(row, update.$set ?? {});
        for (const key of Object.keys(update.$unset ?? {})) {
          delete (row as Record<string, unknown>)[key];
        }
        return row;
      },
    }),
  })),
}));

function tokenFromLastEmail(): string {
  const call = state.sendEmail.mock.calls.at(-1)?.[0] as { text: string } | undefined;
  const match = call?.text.match(/token=([0-9a-f]{64})/);
  if (!match) throw new Error("No confirmation token in the email.");
  return match[1];
}

const signup = {
  email: " Member@Example.TEST ",
  consent: true,
  source: "footer",
};

beforeEach(() => {
  vi.clearAllMocks();
  state.records = [];
  state.sendEmail.mockResolvedValue(undefined);
});

describe("newsletter double opt-in", () => {
  it("creates a pending subscription and emails a hashed-at-rest token", async () => {
    const before = Date.now();
    const result = await subscribeToNewsletter(signup);

    expect(result).toEqual({ status: "pending" });
    expect(state.records).toHaveLength(1);
    const record = state.records[0];
    expect(record.email).toBe("member@example.test");
    expect(record.status).toBe("pending");
    expect(record.confirmationTokenHash).toMatch(/^[0-9a-f]{64}$/);
    expect(record.confirmationExpiresAt!.getTime()).toBeGreaterThanOrEqual(
      before + NEWSLETTER_CONFIRM_TOKEN_TTL_MS - 1000,
    );
    expect(state.sendEmail).toHaveBeenCalledTimes(1);
    expect(state.sendEmail.mock.calls[0][0]).toMatchObject({
      to: "member@example.test",
      subject: expect.stringMatching(/confirm/i),
    });
  });

  it("never stores the raw confirmation token", async () => {
    await subscribeToNewsletter(signup);
    const token = tokenFromLastEmail();

    expect(state.records[0].confirmationTokenHash).toBe(
      hashNewsletterConfirmationToken(token),
    );
    expect(JSON.stringify(state.records[0])).not.toContain(token);
  });

  it("returns the same pending result without emailing an already-active address", async () => {
    await subscribeToNewsletter(signup);
    state.records[0].status = "active";
    state.sendEmail.mockClear();

    const result = await subscribeToNewsletter(signup);

    expect(result).toEqual({ status: "pending" });
    expect(state.sendEmail).not.toHaveBeenCalled();
    expect(state.records).toHaveLength(1);
  });

  it("rotates the token for a pending address", async () => {
    await subscribeToNewsletter(signup);
    const firstToken = tokenFromLastEmail();
    const firstHash = state.records[0].confirmationTokenHash;

    await subscribeToNewsletter(signup);
    const secondToken = tokenFromLastEmail();

    expect(secondToken).not.toBe(firstToken);
    expect(state.records).toHaveLength(1);
    expect(state.records[0].confirmationTokenHash).not.toBe(firstHash);
    expect(state.records[0].confirmationTokenHash).toBe(
      hashNewsletterConfirmationToken(secondToken),
    );
  });

  it("requires confirmation again after an unsubscribe", async () => {
    await subscribeToNewsletter(signup);
    state.records[0].status = "unsubscribed";
    state.records[0].unsubscribedAt = new Date();
    state.sendEmail.mockClear();

    await subscribeToNewsletter(signup);

    expect(state.records[0].status).toBe("pending");
    expect(state.records[0].unsubscribedAt).toBeUndefined();
    expect(state.sendEmail).toHaveBeenCalledTimes(1);
  });
});

describe("newsletter confirmation", () => {
  it("activates a pending subscription exactly once", async () => {
    await subscribeToNewsletter(signup);
    const token = tokenFromLastEmail();

    await expect(confirmNewsletterSubscription(token)).resolves.toBe(true);
    expect(state.records[0].status).toBe("active");
    expect(state.records[0].confirmationTokenHash).toBeUndefined();
    expect(state.records[0].confirmationExpiresAt).toBeUndefined();

    await expect(confirmNewsletterSubscription(token)).resolves.toBe(false);
  });

  it("rejects an unknown or malformed token", async () => {
    await subscribeToNewsletter(signup);

    await expect(confirmNewsletterSubscription("f".repeat(64))).resolves.toBe(false);
    await expect(confirmNewsletterSubscription("not-a-token")).resolves.toBe(false);
    expect(state.records[0].status).toBe("pending");
  });

  it("rejects an expired token", async () => {
    await subscribeToNewsletter(signup);
    const token = tokenFromLastEmail();
    state.records[0].confirmationExpiresAt = new Date(Date.now() - 1000);

    await expect(confirmNewsletterSubscription(token)).resolves.toBe(false);
    expect(state.records[0].status).toBe("pending");
  });

  it("keeps the existing unsubscribe behavior", async () => {
    await subscribeToNewsletter(signup);
    state.records[0].status = "active";
    state.records[0].unsubscribedAt = undefined;

    const { unsubscribeFromNewsletter } = await import("./newsletter");
    const { createNewsletterUnsubscribeToken } = await import("@/lib/newsletter");
    const token = createNewsletterUnsubscribeToken("member@example.test");

    await expect(
      unsubscribeFromNewsletter("member@example.test", token),
    ).resolves.toEqual({ ok: true });
    expect(state.records[0].status).toBe("unsubscribed");
    expect(state.records[0].unsubscribedAt).toBeInstanceOf(Date);
  });
});

describe("newsletter collection scope", () => {
  it("scopes stored records to this gym", async () => {
    await subscribeToNewsletter(signup);
    expect(state.records[0].gymId).toBe(GYM_ID);
  });
});
