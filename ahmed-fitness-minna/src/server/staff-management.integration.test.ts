import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { MongoClient, ObjectId, type Db } from "mongodb";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import type { AuthActor } from "@/lib/authorization";
import { GYM_ID, assignRole } from "@/server/identity";
import { setStaffAccountStatus } from "@/server/staff-management";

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
  return client.db(`staff_status_${Date.now()}_${dbSeq}`);
}

function actor(userId: string, role: AuthActor["role"]): AuthActor {
  return {
    userId,
    name: `${role} Tester`,
    email: `${role.toLowerCase()}.tester@example.test`,
    role,
    permissions: [],
    twoFactorEnabled: false,
    emailVerified: true,
  };
}

/**
 * A desk account with a live session is the only state that answers the question
 * the Owner actually asks: does withdrawing access stop someone who is already
 * signed in at the front desk?
 *
 * The session is written the way Better Auth's Mongo adapter writes it — the
 * user id as an ObjectId, not the string the rest of the app carries. Seeding it
 * as a string would let a deletion that matches nothing in production look
 * correct here.
 */
async function seedSignedInStaff(
  db: Db,
  email: string,
  role: AuthActor["role"],
  assignedBy: string,
): Promise<string> {
  const inserted = await db.collection("user").insertOne({
    _id: new ObjectId(),
    name: "Aisha Bello",
    email,
    emailVerified: true,
    createdAt: new Date(),
  });
  const userId = String(inserted.insertedId);
  await assignRole(userId, role, [], assignedBy, db);
  await db.collection("session").insertOne({
    _id: new ObjectId(),
    userId: inserted.insertedId,
    token: `session-token-${userId}`,
    createdAt: new Date(),
    expiresAt: new Date(Date.now() + 86_400_000),
  });
  return userId;
}

function sessionCount(db: Db, userId: string): Promise<number> {
  return db.collection("session").countDocuments({ userId: { $in: [userId, new ObjectId(userId)] } });
}

async function assignmentOf(db: Db, userId: string) {
  return db.collection("roleAssignments").findOne({ gymId: GYM_ID, userId });
}

describe("withdrawing and restoring a staff account's access", () => {
  it("ends every live session the moment an Owner suspends the account", async () => {
    const db = freshDb();
    const owner = actor("owner-1", "Owner");
    const targetUserId = await seedSignedInStaff(db, "desk@example.test", "Reception", owner.userId);

    await setStaffAccountStatus(owner, targetUserId, true, db);

    expect((await assignmentOf(db, targetUserId))?.suspendedAt).toBeInstanceOf(Date);
    expect(await sessionCount(db, targetUserId)).toBe(0);
    const audit = await db
      .collection("auditLogs")
      .findOne({ gymId: GYM_ID, targetUserId, action: "account.access.suspended" });
    expect(audit?.actorUserId).toBe(owner.userId);
  });

  it("does not hand back a session that predates the suspension when access returns", async () => {
    const db = freshDb();
    const owner = actor("owner-1", "Owner");
    const targetUserId = await seedSignedInStaff(db, "desk@example.test", "Reception", owner.userId);

    await setStaffAccountStatus(owner, targetUserId, true, db);
    await db.collection("session").insertOne({
      _id: new ObjectId(),
      userId: new ObjectId(targetUserId),
      token: "session-from-before",
      createdAt: new Date(),
      expiresAt: new Date(Date.now() + 86_400_000),
    });

    await setStaffAccountStatus(owner, targetUserId, false, db);

    expect((await assignmentOf(db, targetUserId))?.suspendedAt ?? null).toBeNull();
    expect(await sessionCount(db, targetUserId)).toBe(0);
  });

  it("refuses an administrator, leaving the desk account working exactly as it was", async () => {
    const db = freshDb();
    const owner = actor("owner-1", "Owner");
    const targetUserId = await seedSignedInStaff(db, "desk@example.test", "Reception", owner.userId);

    await expect(
      setStaffAccountStatus(actor("admin-1", "Administrator"), targetUserId, true, db),
    ).rejects.toThrow("Only the owner of this gym can change a staff account's access.");

    expect((await assignmentOf(db, targetUserId))?.suspendedAt ?? null).toBeNull();
    expect(await sessionCount(db, targetUserId)).toBe(1);
    const audit = await db
      .collection("auditLogs")
      .findOne({ gymId: GYM_ID, targetUserId, action: "staff.account.status.failed" });
    expect(audit?.outcome).toBe("blocked");
  });

  it("refuses a receptionist their own status, and the Owner their own too", async () => {
    const db = freshDb();
    const owner = actor("owner-1", "Owner");
    const desk = await seedSignedInStaff(db, "desk@example.test", "Reception", owner.userId);

    // The Owner-only rule is checked first, so a desk account that tries to
    // switch itself off is refused for the reason that matters: it is not Owner.
    await expect(
      setStaffAccountStatus(actor(desk, "Reception"), desk, true, db),
    ).rejects.toThrow("Only the owner of this gym can change a staff account's access.");
    await expect(setStaffAccountStatus(owner, owner.userId, true, db)).rejects.toThrow(
      "You cannot change your own account status.",
    );
    expect(await sessionCount(db, desk)).toBe(1);
  });

  it("refuses to treat the Owner account as staff that can be switched off", async () => {
    const db = freshDb();
    const owner = actor("owner-1", "Owner");
    const otherOwner = await seedSignedInStaff(db, "other.owner@example.test", "Owner", owner.userId);

    await expect(setStaffAccountStatus(owner, otherOwner, true, db)).rejects.toThrow(
      "The owner account cannot be changed from staff management.",
    );
    expect(await sessionCount(db, otherOwner)).toBe(1);
  });
});
