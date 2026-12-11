import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { symmetricEncrypt } from "better-auth/crypto";
import { MongoClient, ObjectId, type Db } from "mongodb";
import { MongoMemoryReplSet } from "mongodb-memory-server";

import { GYM_ID } from "@/server/identity";
import {
  inspectTwoFactorRecovery,
  recoverySigningKeys,
  resetTwoFactorEnrollment,
  secretDecrypts,
} from "@/server/two-factor-recovery";

const ENROLMENT_KEY = "the-key-that-sealed-the-enrolment";
const OTHER_KEY = "a-different-deployment-key";

let replSet: MongoMemoryReplSet;
let client: MongoClient;
let db: Db;

async function seal(secret: string, key: string): Promise<string> {
  return symmetricEncrypt({ key, data: secret });
}

async function seedAccount(options: {
  email: string;
  role: string;
  twoFactorEnabled?: boolean;
  enrolment?: { secretKey?: string; verified?: boolean };
  suspended?: boolean;
  sessions?: number;
}): Promise<{ userId: string; objectId: ObjectId }> {
  const objectId = new ObjectId();
  const userId = objectId.toHexString();
  await db.collection("user").insertOne({
    _id: objectId,
    email: options.email,
    name: options.email,
    twoFactorEnabled: options.twoFactorEnabled ?? true,
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  await db.collection("account").insertOne({
    _id: new ObjectId(),
    userId: objectId,
    providerId: "credential",
    // A backup that copies these would turn a recovery into a credential leak.
    hash: `password-hash-for-${userId}`,
    salt: `password-salt-for-${userId}`,
  });
  await db.collection("roleAssignments").insertOne({
    _id: new ObjectId(),
    gymId: GYM_ID,
    userId,
    role: options.role,
    permissions: [],
    assignedBy: null,
    assignedAt: new Date(),
    updatedAt: new Date(),
    ...(options.suspended ? { suspendedAt: new Date() } : {}),
  });
  if (options.enrolment) {
    await db.collection("twoFactor").insertOne({
      _id: new ObjectId(),
      userId: objectId,
      secret: await seal("a".repeat(32), options.enrolment.secretKey ?? ENROLMENT_KEY),
      backupCodes: await seal(JSON.stringify(["AAAAA-BBBBB"]), options.enrolment.secretKey ?? ENROLMENT_KEY),
      verified: options.enrolment.verified ?? true,
      failedVerificationCount: 7,
      lockedUntil: null,
    });
  }
  for (let index = 0; index < (options.sessions ?? 0); index += 1) {
    await db.collection("session").insertOne({
      _id: new ObjectId(),
      userId: objectId,
      token: `token-${userId}-${index}`,
      expiresAt: new Date(Date.now() + 86_400_000),
    });
  }
  return { userId, objectId };
}

beforeAll(async () => {
  replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: "wiredTiger" },
    instanceOpts: [{ args: ["--oplogSize", "64"] }],
  });
  client = await MongoClient.connect(replSet.getUri());
  db = client.db(`recovery-test-${Date.now()}`);
}, 180_000);

afterAll(async () => {
  await client?.close();
  await replSet?.stop();
}, 120_000);

describe("recovery target resolution", () => {
  it("refuses an address no account holds", async () => {
    const result = await inspectTwoFactorRecovery(db, "nobody@lamar.test", [ENROLMENT_KEY]);
    expect(result).toMatchObject({ kind: "refused", code: "NOT_FOUND" });
  });

  it("refuses an empty address", async () => {
    const result = await inspectTwoFactorRecovery(db, "   ", [ENROLMENT_KEY]);
    expect(result).toMatchObject({ kind: "refused", code: "NOT_FOUND" });
  });

  it("refuses a member, so a mistyped address cannot strip a second factor", async () => {
    await seedAccount({ email: "member@lamar.test", role: "Member", enrolment: {} });
    const result = await inspectTwoFactorRecovery(db, "member@lamar.test", [ENROLMENT_KEY]);
    expect(result).toMatchObject({ kind: "refused", code: "NOT_PRIVILEGED" });
  });

  it("refuses a suspended staff account rather than quietly re-opening it", async () => {
    await seedAccount({ email: "gone@lamar.test", role: "Administrator", suspended: true, enrolment: {} });
    const result = await inspectTwoFactorRecovery(db, "gone@lamar.test", [ENROLMENT_KEY]);
    expect(result).toMatchObject({ kind: "refused", code: "SUSPENDED" });
  });

  it("refuses an address that is not stored byte-for-byte", async () => {
    await seedAccount({ email: "Mixed@lamar.test", role: "Administrator", enrolment: {} });
    const result = await inspectTwoFactorRecovery(db, "mixed@lamar.test", [ENROLMENT_KEY]);
    expect(result).toMatchObject({ kind: "refused", code: "AMBIGUOUS" });
  });

  it("refuses when two accounts share the address", async () => {
    const second = new ObjectId();
    await db.collection("user").insertOne({
      _id: second,
      email: "twice@lamar.test",
      name: "twice",
      twoFactorEnabled: true,
    });
    await db.collection("user").insertOne({
      _id: new ObjectId(),
      email: "twice@lamar.test",
      name: "twice again",
      twoFactorEnabled: true,
    });
    const result = await inspectTwoFactorRecovery(db, "twice@lamar.test", [ENROLMENT_KEY]);
    expect(result).toMatchObject({ kind: "refused", code: "AMBIGUOUS" });
  });

  it("refuses an account with nothing to reset", async () => {
    await seedAccount({ email: "clean@lamar.test", role: "Administrator", twoFactorEnabled: false });
    const result = await inspectTwoFactorRecovery(db, "clean@lamar.test", [ENROLMENT_KEY]);
    expect(result).toMatchObject({ kind: "refused", code: "NO_ENROLMENT" });
  });

  it("reports an enrolment this key can still verify", async () => {
    await seedAccount({ email: "readable@lamar.test", role: "Administrator", enrolment: {} });
    const result = await inspectTwoFactorRecovery(db, "readable@lamar.test", [ENROLMENT_KEY]);
    expect(result.kind === "ok" && result.subject.enrolmentReadable).toBe(true);
  });

  it("reports an enrolment sealed by a key nobody here holds", async () => {
    await seedAccount({
      email: "rotated@lamar.test",
      role: "Administrator",
      enrolment: { secretKey: OTHER_KEY },
    });
    const result = await inspectTwoFactorRecovery(db, "rotated@lamar.test", [ENROLMENT_KEY]);
    expect(
      result.kind === "ok" && {
        readable: result.subject.enrolmentReadable,
        verified: result.subject.enrolmentVerified,
        attempts: result.subject.failedAttempts,
        role: result.subject.role,
      },
    ).toEqual({ readable: false, verified: true, attempts: 7, role: "Administrator" });
  });

  it("treats an enabled flag with no row as something to reset, not as nothing to do", async () => {
    await seedAccount({ email: "orphan@lamar.test", role: "Administrator", twoFactorEnabled: true });
    const result = await inspectTwoFactorRecovery(db, "orphan@lamar.test", [ENROLMENT_KEY]);
    expect(result.kind === "ok" && result.subject.enrolmentId).toBe(null);
  });
});

describe("enrolment reset", () => {
  it("clears only the named account", async () => {
    const target = await seedAccount({ email: "owner1@lamar.test", role: "Owner", enrolment: {}, sessions: 2 });
    const colleague = await seedAccount({
      email: "admin2@lamar.test",
      role: "Administrator",
      enrolment: { secretKey: ENROLMENT_KEY },
      sessions: 1,
    });

    const inspection = await inspectTwoFactorRecovery(db, "owner1@lamar.test", [ENROLMENT_KEY]);
    expect(inspection.kind).toBe("ok");
    if (inspection.kind !== "ok") return;

    const result = await resetTwoFactorEnrollment(db, inspection.subject, { revokeSessions: true });
    expect(result).toMatchObject({ deletedEnrolments: 1, flagCleared: true, revokedSessions: 2 });

    expect(await db.collection("twoFactor").countDocuments({ userId: target.objectId })).toBe(0);
    const after = await db.collection("user").findOne({ _id: target.objectId });
    expect(after?.twoFactorEnabled).toBe(false);
    // Password, identity and role survive the reset.
    expect(await db.collection("account").countDocuments({ userId: target.objectId })).toBe(1);
    const assignment = await db.collection("roleAssignments").findOne({ userId: target.userId });
    expect(assignment?.role).toBe("Owner");

    expect(await db.collection("twoFactor").countDocuments({ userId: colleague.objectId })).toBe(1);
    const kept = await db.collection("user").findOne({ _id: colleague.objectId });
    expect(kept?.twoFactorEnabled).toBe(true);
    expect(await db.collection("session").countDocuments({ userId: colleague.objectId })).toBe(1);
  });

  it("records the recovery as auditable events without any authentication material", async () => {
    await seedAccount({ email: "owner2@lamar.test", role: "Administrator", enrolment: { secretKey: OTHER_KEY } });
    const inspection = await inspectTwoFactorRecovery(db, "owner2@lamar.test", [ENROLMENT_KEY]);
    if (inspection.kind !== "ok") throw new Error("expected an ok inspection");
    const result = await resetTwoFactorEnrollment(db, inspection.subject);

    const entries = await db
      .collection<{ action: string; targetUserId?: string; requestId?: string; changedSections?: string[] }>
      ("auditLogs")
      .find({ action: { $regex: "^auth\\.mfa\\.recovery\\." } })
      .sort({ occurredAt: 1 })
      .toArray();
    const mine = entries.filter((entry) => entry.requestId === result.requestId);
    expect(mine.map((entry) => entry.action)).toEqual([
      "auth.mfa.recovery.attempted",
      "auth.mfa.recovery.succeeded",
    ]);
    expect(mine.every((entry) => entry.targetUserId === inspection.subject.userId)).toBe(true);
    expect(mine[1]).toMatchObject({ outcome: "success", changedSections: ["twoFactorEnrollment"] });
    const dumped = JSON.stringify(mine);
    expect(dumped).not.toContain("AAAAA-BBBBB");
    expect(dumped).not.toMatch(/"secret"/);
  });

  it("snapshots what it destroyed and leaves the password material out", async () => {
    await seedAccount({ email: "owner3@lamar.test", role: "Administrator", enrolment: { secretKey: OTHER_KEY } });
    const inspection = await inspectTwoFactorRecovery(db, "owner3@lamar.test", [ENROLMENT_KEY]);
    if (inspection.kind !== "ok") throw new Error("expected an ok inspection");
    const result = await resetTwoFactorEnrollment(db, inspection.subject);

    expect(result.backup).toMatchObject({
      schema: "lamar-2fa-recovery-backup/v1",
      email: "owner3@lamar.test",
      role: "Administrator",
      userId: inspection.subject.userId,
      userFields: { twoFactorEnabled: true },
    });
    expect(result.backup.enrolment).not.toBeNull();
    // Restoring needs the ciphertext, so it is kept; the plaintext is not in it.
    expect(await secretDecrypts(result.backup.enrolment?.secret, [OTHER_KEY])).toBe(true);
    expect(await secretDecrypts(result.backup.enrolment?.secret, [ENROLMENT_KEY])).toBe(false);
    const dumped = JSON.stringify(result.backup);
    expect(dumped).not.toContain("password-hash-for-");
    expect(dumped).not.toContain("password-salt-for-");
    expect(String(result.backup.enrolment?.secret)).not.toContain("aaaaaaaa");
  });

  it("cannot be turned into a second reset of the same account", async () => {
    await seedAccount({ email: "owner4@lamar.test", role: "Administrator", enrolment: { secretKey: OTHER_KEY } });
    const first = await inspectTwoFactorRecovery(db, "owner4@lamar.test", [ENROLMENT_KEY]);
    if (first.kind !== "ok") throw new Error("expected an ok inspection");
    await resetTwoFactorEnrollment(db, first.subject);

    const again = await inspectTwoFactorRecovery(db, "owner4@lamar.test", [ENROLMENT_KEY]);
    expect(again).toMatchObject({ kind: "refused", code: "NO_ENROLMENT" });
  });

  it("leaves sessions alone unless they were asked for", async () => {
    const kept = await seedAccount({
      email: "owner5@lamar.test",
      role: "Administrator",
      enrolment: { secretKey: OTHER_KEY },
      sessions: 3,
    });
    const inspection = await inspectTwoFactorRecovery(db, "owner5@lamar.test", [ENROLMENT_KEY]);
    if (inspection.kind !== "ok") throw new Error("expected an ok inspection");
    const result = await resetTwoFactorEnrollment(db, inspection.subject);
    expect(result.revokedSessions).toBe(0);
    expect(await db.collection("session").countDocuments({ userId: kept.objectId })).toBe(3);
  });
});

describe("signing key collection", () => {
  it("reads the single secret and the rotation list together", () => {
    expect(recoverySigningKeys({ BETTER_AUTH_SECRET: " one ", BETTER_AUTH_SECRETS: "two, three," })).toEqual([
      "one",
      "two",
      "three",
    ]);
  });

  it("ignores an environment with no secret at all", () => {
    expect(recoverySigningKeys({})).toEqual([]);
  });
});
