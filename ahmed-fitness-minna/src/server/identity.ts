import "server-only";
import {
  ObjectId,
  type ClientSession,
  type Collection,
  type Db,
  type Document,
} from "mongodb";
import { type AuthPermission } from "@/lib/auth-permissions";
import { ensureDatabaseIndexGroup } from "@/lib/database-initialization";
import { getDb } from "@/lib/mongodb";
import { rawConfig } from "../../gym.config";

export const GYM_ID = process.env.GYM_ID?.trim() || "primary";

export const AUTH_ROLES = ["Owner", "Administrator", "Trainer", "Reception", "Member"] as const;
export type AuthRole = (typeof AUTH_ROLES)[number];
export { STAFF_PROVISIONING_ROLES } from "@/lib/authorization";
export { AUTH_PERMISSIONS, type AuthPermission } from "@/lib/auth-permissions";

export type RoleAssignment = {
  _id?: ObjectId;
  gymId: string;
  userId: string;
  role: AuthRole;
  permissions: AuthPermission[];
  assignedBy: string | null;
  assignedAt: Date;
  updatedAt: Date;
  suspendedAt?: Date;
  suspendedBy?: string;
};

export type TrainerAssignment = {
  _id?: ObjectId;
  gymId: string;
  trainerUserId: string;
  memberUserId: string;
  active: boolean;
  assignedAt: Date;
  assignedBy?: string;
  updatedAt?: Date;
  removedAt?: Date;
  removedBy?: string;
};

export type GymIdentity = {
  _id: string;
  name: string;
  createdAt: Date;
  updatedAt: Date;
};

export type AuditAction =
  | "member.account.create.attempted"
  | "member.account.create.succeeded"
  | "member.account.create.failed"
  | "member.profile.create.attempted"
  | "member.profile.create.succeeded"
  | "member.profile.create.failed"
  | "member.profile.update.attempted"
  | "member.profile.update.succeeded"
  | "member.profile.update.failed"
  | "staff.account.create.attempted"
  | "staff.account.create.succeeded"
  | "staff.account.create.failed"
  | "staff.permissions.update.attempted"
  | "staff.permissions.update.succeeded"
  | "staff.permissions.update.failed"
  | "staff.invitation.sent"
  | "staff.invitation.resent"
  | "staff.invitation.accepted"
  | "staff.invitation.blocked"
  | "staff.account.status.failed"
  | "trainer.profile.create.attempted"
  | "trainer.profile.create.succeeded"
  | "trainer.profile.create.failed"
  | "trainer.profile.update.attempted"
  | "trainer.profile.update.succeeded"
  | "trainer.profile.update.failed"
  | "trainer.assignment.add.attempted"
  | "trainer.assignment.added"
  | "trainer.assignment.add.failed"
  | "trainer.assignment.remove.attempted"
  | "trainer.assignment.removed"
  | "trainer.assignment.remove.failed"
  | "membership.plan.create.attempted"
  | "membership.plan.created"
  | "membership.plan.create.failed"
  | "membership.plan.update.attempted"
  | "membership.plan.updated"
  | "membership.plan.update.failed"
  | "membership.plan.status.update.attempted"
  | "membership.plan.status.updated"
  | "membership.plan.status.update.failed"
  | "membership.payment.initialize.attempted"
  | "membership.payment.initialized"
  | "membership.payment.initialize.failed"
  | "membership.payment.verify.attempted"
  | "membership.payment.verified"
  | "membership.payment.verify.failed"
  | "membership.payment.activation.failed"
  | "membership.payment.late-success.detected"
  | "subscription.status.update.attempted"
  | "subscription.status.updated"
  | "subscription.status.update.failed"
  | "owner.bootstrap.attempted"
  | "owner.bootstrap.succeeded"
  | "owner.bootstrap.failed"
  | "account.access.suspended"
  | "account.access.restored"
  | "gym.settings.update.attempted"
  | "gym.settings.update.succeeded"
  | "gym.settings.update.failed"
  | "auth.login.succeeded"
  | "auth.login.failed"
  | "auth.login.rate_limited"
  | "auth.signup.succeeded"
  | "auth.signup.failed"
  | "auth.signup.rate_limited"
  | "auth.password-reset.requested"
  | "auth.password-reset.completed"
  | "auth.password-reset.failed"
  | "auth.mfa.enrolled"
  | "auth.mfa.verified"
  | "auth.mfa.disabled"
  | "auth.mfa.failed"
  | "auth.mfa.recovery.attempted"
  | "auth.mfa.recovery.succeeded"
  | "auth.mfa.recovery.failed"
  | "auth.email-verification.link.requested"
  | "auth.email-verification.link.failed"
  | "auth.email-verification.link.succeeded"
  | "auth.email-verification.link.reused"
  | "auth.email-verification.rate_limited"
  | "auth.otp.sent"
  | "auth.otp.blocked"
  | "auth.otp.verified"
  | "auth.otp.failed"
  | "auth.otp.rate_limited"
  | "auth.password.changed"
  | "auth.password.change.failed"
  | "auth.request.rate_limited"
  | "leads.export.succeeded"
  | "leads.export.failed"
  | "storage.image.upload.attempted"
  | "storage.image.upload.succeeded"
  | "storage.image.upload.failed"
  | "account.avatar.update.attempted"
  | "account.avatar.update.succeeded"
  | "account.avatar.update.failed"
  | "account.avatar.remove.attempted"
  | "account.avatar.remove.succeeded"
  | "account.avatar.remove.failed"
  | "storage.document.upload.attempted"
  | "storage.document.upload.succeeded"
  | "storage.document.upload.failed"
  | "storage.asset.view.attempted"
  | "storage.asset.view.succeeded"
  | "storage.asset.view.failed"
  | "storage.asset.download.attempted"
  | "storage.asset.download.succeeded"
  | "storage.asset.download.failed"
  | "storage.asset.delete.attempted"
  | "storage.asset.delete.succeeded"
  | "storage.asset.delete.failed";

export type AuditEntry = {
  _id?: ObjectId;
  gymId: string;
  actorUserId: string | null;
  targetUserId?: string;
  action: AuditAction;
  occurredAt: Date;
  requestedRole?: AuthRole;
  requestedPermissions?: AuthPermission[];
  changedSections?: string[];
  /** Structured, secret-free context for authentication/security events. */
  outcome?: "success" | "failure" | "blocked";
  ipAddress?: string;
  requestId?: string;
  identifierHash?: string;
};

type OwnerBootstrapRecord = {
  _id: string;
  emailHash: string;
  state: "running" | "failed" | "completed";
  leaseToken: string;
  leaseExpiresAt: Date;
  userId?: string;
  createdAt: Date;
  updatedAt: Date;
};

function roleAssignments(db: Db): Collection<RoleAssignment> {
  return db.collection<RoleAssignment>("roleAssignments");
}

export async function ensureIdentityIndexes(db?: Db): Promise<void> {
  const database = db ?? (await getDb());
  await ensureDatabaseIndexGroup(database, "identity");
}

export async function ensureGymIdentity(db?: Db): Promise<void> {
  const database = db ?? (await getDb());
  const now = new Date();
  await database.collection<GymIdentity>("gyms").updateOne(
    { _id: GYM_ID },
    {
      $setOnInsert: {
        name: process.env.GYM_NAME?.trim() || rawConfig.brand.name,
        createdAt: now,
      },
      $set: { updatedAt: now },
    },
    { upsert: true },
  );
}

export async function assignRole(
  userId: string,
  role: AuthRole,
  permissions: AuthPermission[] = [],
  assignedBy: string | null = null,
  db?: Db,
): Promise<void> {
  const database = db ?? (await getDb());
  await ensureIdentityIndexes(database);
  await ensureGymIdentity(database);
  const now = new Date();
  await roleAssignments(database).updateOne(
    { gymId: GYM_ID, userId },
    {
      $set: { role, permissions, assignedBy, updatedAt: now },
      $setOnInsert: { gymId: GYM_ID, userId, assignedAt: now },
    },
    { upsert: true },
  );
}

export async function isAccountSuspended(
  userId: string,
  db?: Db,
): Promise<boolean> {
  const assignment = await getRoleAssignment(userId, db);
  return assignment?.suspendedAt instanceof Date;
}

/**
 * Better Auth's Mongo adapter stores a 24-character id as an ObjectId, while the
 * rest of the app carries it as a string. A session query written with the
 * string alone matches nothing, so `deleteMany` reports success and leaves the
 * document behind — which is how a suspended account could keep using the
 * session it had before the Owner withdrew its access.
 */
export function authUserIdFilter(userId: string): string | Document {
  return /^[a-f\d]{24}$/i.test(userId) ? { $in: [userId, new ObjectId(userId)] } : userId;
}

/**
 * A Google-only account has no credential row, so there is no password for it to
 * confirm. Better Auth refuses the attempt with the same code it uses for a wrong
 * password, which sends the owner of such an account to change a password they
 * never set. The enrolment route asks here instead so it can say what is missing.
 */
export async function hasPasswordCredential(userId: string, db?: Db): Promise<boolean> {
  const database = db ?? (await getDb());
  const account = await database
    .collection<{ password?: unknown }>("account")
    .findOne({ userId: authUserIdFilter(userId), providerId: "credential" });
  return typeof account?.password === "string" && account.password.length > 0;
}

export async function setAccountSuspension(
  userId: string,
  actorUserId: string,
  suspended: boolean,
  db?: Db,
): Promise<void> {
  const database = db ?? (await getDb());
  await ensureIdentityIndexes(database);
  const assignments = roleAssignments(database);
  const current = await assignments.findOne({ gymId: GYM_ID, userId });
  if (!current) throw new Error("The account has no role assignment.");

  const sessions = database.collection("session");
  if (suspended) {
    const now = new Date();
    const updated = await assignments.updateOne(
      { gymId: GYM_ID, userId },
      { $set: { suspendedAt: now, suspendedBy: actorUserId, updatedAt: now } },
    );
    if (updated.matchedCount !== 1) throw new Error("The account suspension state could not be saved.");
    await sessions.deleteMany({ userId: authUserIdFilter(userId) });
    if (!current.suspendedAt) {
      await writeAuditEntry(
        { actorUserId, targetUserId: userId, action: "account.access.suspended" },
        database,
      );
    }
    return;
  }

  if (!current.suspendedAt) return;
  await sessions.deleteMany({ userId: authUserIdFilter(userId) });
  const updated = await assignments.updateOne(
    { gymId: GYM_ID, userId },
    { $unset: { suspendedAt: "", suspendedBy: "" }, $set: { updatedAt: new Date() } },
  );
  if (updated.matchedCount !== 1) throw new Error("The account suspension state could not be restored.");
  await writeAuditEntry(
    { actorUserId, targetUserId: userId, action: "account.access.restored" },
    database,
  );
}

export async function claimOwnerBootstrap(
  emailHash: string,
  leaseToken: string,
  db: Db,
): Promise<OwnerBootstrapRecord> {
  const records = db.collection<OwnerBootstrapRecord>("ownerBootstrap");
  const now = new Date();
  const leaseExpiresAt = new Date(now.getTime() + 30 * 60 * 1000);
  try {
    const result = await records.insertOne({
      _id: GYM_ID,
      emailHash,
      state: "running",
      leaseToken,
      leaseExpiresAt,
      createdAt: now,
      updatedAt: now,
    });
    const record = await records.findOne({ _id: result.insertedId });
    if (!record) throw new Error("Could not read the owner bootstrap claim.");
    return record;
  } catch (error) {
    if (
      typeof error !== "object" ||
      error === null ||
      !("code" in error) ||
      error.code !== 11000
    ) {
      throw error;
    }
  }

  const existing = await records.findOne({ _id: GYM_ID });
  if (!existing) throw new Error("Could not read the owner bootstrap claim.");
  if (existing.state === "completed") {
    throw new Error("An owner account is already provisioned.");
  }
  if (existing.emailHash !== emailHash) {
    throw new Error("A failed owner bootstrap can only be retried with the same email address.");
  }

  const reclaimed = await records.findOneAndUpdate(
    {
      _id: GYM_ID,
      emailHash,
      $or: [
        { state: "failed" },
        { state: "running", leaseExpiresAt: { $lte: now } },
      ],
    },
    {
      $set: {
        state: "running",
        leaseToken,
        leaseExpiresAt,
        updatedAt: now,
      },
    },
    { returnDocument: "after" },
  );
  if (!reclaimed) throw new Error("An owner bootstrap is already in progress.");
  return reclaimed;
}

export async function updateOwnerBootstrap(
  leaseToken: string,
  update: { state: "running" | "failed" | "completed"; userId?: string },
  db: Db,
): Promise<void> {
  const result = await db.collection<OwnerBootstrapRecord>("ownerBootstrap").updateOne(
    { _id: GYM_ID, leaseToken, state: "running" },
    {
      $set: {
        ...update,
        updatedAt: new Date(),
        leaseExpiresAt:
          update.state === "running" ? new Date(Date.now() + 30 * 60 * 1000) : new Date(0),
      },
      ...(update.state === "running" ? {} : { $unset: { leaseToken: "" } }),
    },
  );
  if (result.matchedCount !== 1) {
    throw new Error("The owner bootstrap lease is no longer active.");
  }
}

export async function getRoleAssignment(
  userId: string,
  db?: Db,
): Promise<RoleAssignment | null> {
  const database = db ?? (await getDb());
  await ensureIdentityIndexes(database);
  return roleAssignments(database).findOne({ gymId: GYM_ID, userId });
}

/**
 * Address and display name for the security notifications that start from an
 * account id rather than a user record. Returns null when the account has no
 * usable address so a caller never sends mail to an empty recipient.
 */
export async function getUserContact(
  userId: string,
  db?: Db,
): Promise<{ name: string; email: string } | null> {
  const database = db ?? (await getDb());
  const user = await database
    .collection("user")
    .findOne(
      {
        _id: /^[a-f\d]{24}$/i.test(userId) ? new ObjectId(userId) : userId,
      } as Document,
      { projection: { name: 1, email: 1 } },
    );
  const email = typeof user?.email === "string" ? user.email.trim() : "";
  if (!email) return null;
  return { name: typeof user?.name === "string" ? user.name : "", email };
}

export async function isTrainerAssignedToMember(
  trainerUserId: string,
  memberUserId: string,
  db?: Db,
): Promise<boolean> {
  const database = db ?? (await getDb());
  await ensureIdentityIndexes(database);
  const [assignment, trainer, member, trainerProfile] = await Promise.all([
    database.collection<TrainerAssignment>("trainerAssignments").findOne({
      gymId: GYM_ID,
      trainerUserId,
      memberUserId,
      active: true,
    }),
    roleAssignments(database).findOne({ gymId: GYM_ID, userId: trainerUserId }),
    roleAssignments(database).findOne({ gymId: GYM_ID, userId: memberUserId }),
    database.collection("trainerProfiles").findOne({
      gymId: GYM_ID,
      userId: trainerUserId,
      active: true,
    }),
  ]);
  return (
    assignment !== null &&
    trainer?.role === "Trainer" &&
    !trainer.suspendedAt &&
    member?.role === "Member" &&
    !member.suspendedAt &&
    trainerProfile !== null
  );
}

export async function writeAuditEntry(
  entry: Omit<AuditEntry, "_id" | "gymId" | "occurredAt">,
  db?: Db,
  session?: ClientSession,
): Promise<void> {
  const database = db ?? (await getDb());
  // Callers that pass a session are inside a transaction where DDL is unsafe;
  // they must pre-warm identity indexes before opening it.
  if (session) {
    await database.collection<AuditEntry>("auditLogs").insertOne(
      { ...entry, gymId: GYM_ID, occurredAt: new Date() },
      { session },
    );
    return;
  }
  await ensureIdentityIndexes(database);
  await database.collection<AuditEntry>("auditLogs").insertOne({
    ...entry,
    gymId: GYM_ID,
    occurredAt: new Date(),
  });
}
