import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { MongoClient, ObjectId, type Db } from "mongodb";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { GYM_ID } from "@/server/identity";
import { markStaffInvitationDelivery } from "@/server/staff-invitations";
import { sendStaffActivationInvitation } from "@/server/provisioning";

const requestPasswordReset = vi.hoisted(() => vi.fn());

/**
 * The invitation email is emitted from inside Better Auth's reset endpoint, whose
 * mailer failure it logs and swallows. Stubbing that call reproduces the only
 * shape the real code can see: a resolved request whose message never left.
 */
vi.mock("@/lib/auth", () => ({
  getAuth: () => ({ api: { requestPasswordReset } }),
  getAuthBaseURL: () => "http://127.0.0.1:3100",
}));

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
  return client.db(`invitation_delivery_${Date.now()}_${dbSeq}`);
}

function invite(db: Db, userId: string) {
  return sendStaffActivationInvitation({
    userId,
    email: "desk@example.test",
    role: "Reception",
    actorUserId: "owner-1",
    db,
  });
}

describe("what the Owner is told about an invitation", () => {
  it("refuses to report a send the mail service rejected", async () => {
    const db = freshDb();
    const userId = new ObjectId().toHexString();
    requestPasswordReset.mockImplementation(async () => {
      await markStaffInvitationDelivery(userId, "failed", "Error", db);
      return { status: true };
    });

    await expect(invite(db, userId)).rejects.toThrow(
      "The activation email could not be delivered.",
    );
    expect(
      await db
        .collection("auditLogs")
        .countDocuments({ gymId: GYM_ID, action: "staff.invitation.sent", targetUserId: userId }),
    ).toBe(0);
  });

  it("audits the invitation once the mail service has accepted it", async () => {
    const db = freshDb();
    const userId = new ObjectId().toHexString();
    requestPasswordReset.mockImplementation(async () => {
      await markStaffInvitationDelivery(userId, "sent", undefined, db);
      return { status: true };
    });

    await expect(invite(db, userId)).resolves.toMatchObject({
      status: "pending",
      role: "Reception",
    });
    expect(
      await db
        .collection("auditLogs")
        .countDocuments({ gymId: GYM_ID, action: "staff.invitation.sent", targetUserId: userId }),
    ).toBe(1);
  });
});
