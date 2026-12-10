import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { MongoClient, ObjectId, type Db } from "mongodb";
import { MongoMemoryReplSet } from "mongodb-memory-server";

import { GYM_ID } from "@/server/identity";
import {
  completeStaffInvitation,
  getPendingStaffInvitation,
  getStaffInvitation,
  listStaffInvitations,
  markStaffInvitationDelivery,
  recordStaffInvitation,
  STAFF_INVITATION_TTL_MS,
} from "@/server/staff-invitations";

let replSet: MongoMemoryReplSet;
let client: MongoClient;
let dbSeq = 0;

beforeAll(async () => {
  replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: "wiredTiger" },
    instanceOpts: [{ args: ["--oplogSize", "64"] }],
  });
  client = await MongoClient.connect(replSet.getUri());
}, 180_000);

afterAll(async () => {
  await client?.close();
  await replSet?.stop();
}, 120_000);

function freshDb(): Db {
  dbSeq += 1;
  return client.db(`staff_invitations_${Date.now()}_${dbSeq}`);
}

async function seedUser(db: Db, email: string): Promise<string> {
  const result = await db.collection("user").insertOne({
    _id: new ObjectId(),
    name: "Aisha Bello",
    email,
    emailVerified: false,
    createdAt: new Date(),
  });
  return String(result.insertedId);
}

describe("staff invitation records", () => {
  it("creates the record on the very first invitation", async () => {
    const db = freshDb();
    const userId = await seedUser(db, "first@example.test");

    const summary = await recordStaffInvitation({
      userId,
      email: "first@example.test",
      role: "Reception",
      actorUserId: "owner-1",
      db,
    });

    expect(summary).toMatchObject({ status: "pending", role: "Reception", resendCount: 1 });
    expect(new Date(summary.expiresAt).getTime() - new Date(summary.sentAt).getTime()).toBe(
      STAFF_INVITATION_TTL_MS,
    );
    expect(await db.collection("staffInvitations").countDocuments()).toBe(1);
  });

  it("refreshes the same row when an invitation is resent", async () => {
    const db = freshDb();
    const userId = await seedUser(db, "resent@example.test");
    const args = { userId, email: "resent@example.test", role: "Reception" as const, actorUserId: "owner-1", db };

    await recordStaffInvitation(args);
    const second = await recordStaffInvitation(args);

    expect(second.resendCount).toBe(2);
    expect(await db.collection("staffInvitations").countDocuments()).toBe(1);
    expect(await getStaffInvitation(userId, db)).toMatchObject({ status: "pending", resendCount: 2 });
  });

  it("reports an unused invitation as expired once its window closes", async () => {
    const db = freshDb();
    const userId = await seedUser(db, "expired@example.test");
    const sentAt = new Date("2026-01-01T10:00:00.000Z");
    vi.setSystemTime(sentAt);
    try {
      await recordStaffInvitation({
        userId,
        email: "expired@example.test",
        role: "Reception",
        actorUserId: "owner-1",
        db,
      });
      expect(await getPendingStaffInvitation(userId, db)).toMatchObject({ status: "pending" });
      vi.setSystemTime(new Date(sentAt.getTime() + STAFF_INVITATION_TTL_MS + 1_000));
      // The row keeps reporting the window the Owner was shown; what actually
      // kills a lapsed link is the library token's own expiry, not this record.
      expect(await getPendingStaffInvitation(userId, db)).toMatchObject({ status: "expired" });
      expect(await getStaffInvitation(userId, db)).toMatchObject({ status: "expired" });
    } finally {
      vi.useRealTimers();
    }
  });

  it("verifies the account and consumes the invitation exactly once", async () => {
    const db = freshDb();
    const userId = await seedUser(db, "accept@example.test");
    await recordStaffInvitation({
      userId,
      email: "accept@example.test",
      role: "Reception",
      actorUserId: "owner-1",
      db,
    });

    const accepted = await completeStaffInvitation(userId, db);
    expect(accepted).toMatchObject({ status: "accepted" });
    const user = await db.collection("user").findOne({ _id: new ObjectId(userId) });
    expect(user?.emailVerified).toBe(true);
    expect(await completeStaffInvitation(userId, db)).toBeNull();
    expect(
      await db
        .collection("auditLogs")
        .countDocuments({ gymId: GYM_ID, action: "staff.invitation.accepted", targetUserId: userId }),
    ).toBe(1);
  });

  it("lists invitations for the staff directory without inventing rows", async () => {
    const db = freshDb();
    const invited = await seedUser(db, "listed@example.test");
    const other = await seedUser(db, "untouched@example.test");
    await recordStaffInvitation({
      userId: invited,
      email: "listed@example.test",
      role: "Trainer",
      actorUserId: "owner-1",
      db,
    });

    const summaries = await listStaffInvitations([invited, other], db);
    expect(summaries.get(invited)).toMatchObject({ role: "Trainer", status: "pending" });
    expect(summaries.has(other)).toBe(false);
  });

  it("keeps the delivery outcome of the newest attempt only", async () => {
    const db = freshDb();
    const userId = await seedUser(db, "delivery@example.test");
    const args = {
      userId,
      email: "delivery@example.test",
      role: "Reception" as const,
      actorUserId: "owner-1",
      db,
    };

    await recordStaffInvitation(args);
    await markStaffInvitationDelivery(userId, "failed", "ESMTP", db);
    expect(await getStaffInvitation(userId, db)).toMatchObject({
      status: "pending",
      delivery: "failed",
    });

    // An outage must not outlive the link it blocked: resending is a fresh attempt,
    // so the Owner is judged on whether this mail went out, not the last one.
    await recordStaffInvitation(args);
    expect(await getStaffInvitation(userId, db)).toMatchObject({
      delivery: "queued",
      resendCount: 2,
    });
    await markStaffInvitationDelivery(userId, "sent", undefined, db);
    expect(await getStaffInvitation(userId, db)).toMatchObject({ delivery: "sent" });
  });
});
