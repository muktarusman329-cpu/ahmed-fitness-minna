import "server-only";
import { ObjectId, type Db } from "mongodb";
import { ensureDatabaseIndexGroup } from "@/lib/database-initialization";
import { getDb } from "@/lib/mongodb";
import { GYM_ID, writeAuditEntry, type AuthRole } from "@/server/identity";

/**
 * The activation link is a Better Auth password-reset token, and that window is
 * the library's global `resetPasswordTokenExpiresIn` default of one hour. This
 * constant mirrors it so the Owner is never shown an expiry a link cannot keep;
 * an expired invitation is recovered by resending, not by stretching the token.
 */
export const STAFF_INVITATION_TTL_MS = 60 * 60 * 1000;

export type StaffInvitationState = "pending" | "accepted" | "expired";

type StaffInvitationRecord = {
  _id: string;
  gymId: string;
  userId: string;
  email: string;
  role: AuthRole;
  status: "pending" | "accepted";
  invitedByUserId: string;
  createdAt: Date;
  sentAt: Date;
  expiresAt: Date;
  acceptedAt: Date | null;
  resendCount: number;
  updatedAt: Date;
  /** Outcome of the most recent attempt to hand this invitation to the mail service. */
  delivery: StaffInvitationDelivery;
  deliveryError: string | null;
};

export type StaffInvitationDelivery = "queued" | "sent" | "failed";

export type StaffInvitationSummary = {
  status: StaffInvitationState;
  role: AuthRole;
  sentAt: string;
  expiresAt: string;
  acceptedAt: string | null;
  resendCount: number;
  delivery: StaffInvitationDelivery;
};

/**
 * The address the Owner typed is not something the invitee chooses, so the
 * message has to name the workspace they will land in and the title others see.
 * "Reception" is the stored role; "Receptionist" is what a person reads.
 */
const STAFF_ROLE_PRESENTATION: Record<AuthRole, { roleLabel: string; workspaceLabel: string }> = {
  Owner: { roleLabel: "Owner", workspaceLabel: "owner workspace" },
  Administrator: { roleLabel: "Administrator", workspaceLabel: "management dashboard" },
  Trainer: { roleLabel: "Trainer", workspaceLabel: "trainer workspace" },
  Reception: { roleLabel: "Receptionist", workspaceLabel: "check-in desk" },
  Member: { roleLabel: "Member", workspaceLabel: "member dashboard" },
};

export function describeStaffRole(role: AuthRole): {
  roleLabel: string;
  workspaceLabel: string;
} {
  return STAFF_ROLE_PRESENTATION[role];
}

/** One row per account: resending refreshes it instead of stacking invitations. */
function invitationId(userId: string): string {
  return `${GYM_ID}:${userId}`;
}

function summarize(record: StaffInvitationRecord): StaffInvitationSummary {
  return {
    status:
      record.status === "accepted"
        ? "accepted"
        : record.expiresAt.getTime() > Date.now()
          ? "pending"
          : "expired",
    role: record.role,
    sentAt: record.sentAt.toISOString(),
    expiresAt: record.expiresAt.toISOString(),
    acceptedAt: record.acceptedAt?.toISOString() ?? null,
    resendCount: record.resendCount,
    delivery: record.delivery ?? "queued",
  };
}

function userFilter(userId: string): Record<string, unknown> {
  return { _id: /^[a-f\d]{24}$/i.test(userId) ? new ObjectId(userId) : userId };
}

export async function recordStaffInvitation({
  userId,
  email,
  role,
  actorUserId,
  db,
}: {
  userId: string;
  email: string;
  role: AuthRole;
  actorUserId: string;
  db: Db;
}): Promise<StaffInvitationSummary> {
  await ensureDatabaseIndexGroup(db, "staff-invitations");
  const now = new Date();
  const record = await db.collection<StaffInvitationRecord>("staffInvitations").findOneAndUpdate(
    { _id: invitationId(userId) },
    {
      $set: {
        gymId: GYM_ID,
        userId,
        email,
        role,
        status: "pending",
        invitedByUserId: actorUserId,
        sentAt: now,
        expiresAt: new Date(now.getTime() + STAFF_INVITATION_TTL_MS),
        acceptedAt: null,
        delivery: "queued",
        deliveryError: null,
        updatedAt: now,
      },
      $setOnInsert: { createdAt: now },
      $inc: { resendCount: 1 },
    },
    { returnDocument: "after", upsert: true },
  );
  if (!record) throw new Error("The staff invitation could not be recorded.");
  return summarize(record);
}

/**
 * Better Auth asks the mailer inside a task whose rejection it logs and swallows,
 * so a mail-server outage still answers the reset request with success. The send
 * hook is the only place that can see the difference, and it records it here so
 * the Owner is told an invitation failed rather than shown a confirmation for
 * mail that never left the building.
 */
export async function markStaffInvitationDelivery(
  userId: string,
  outcome: Exclude<StaffInvitationDelivery, "queued">,
  errorName?: string,
  db?: Db,
): Promise<void> {
  const database = db ?? (await getDb());
  await ensureDatabaseIndexGroup(database, "staff-invitations");
  await database
    .collection<StaffInvitationRecord>("staffInvitations")
    .updateOne(
      { _id: invitationId(userId) },
      {
        $set: {
          delivery: outcome,
          deliveryError: errorName ?? null,
          updatedAt: new Date(),
        },
      },
    );
}

/**
 * A pending invitation is what turns the library's generic reset mail into the
 * gym's activation mail. The lookup is keyed on the account id the library
 * resolved, so nothing a client can control decides which message is sent.
 */
export async function getPendingStaffInvitation(
  userId: string,
  db?: Db,
): Promise<StaffInvitationSummary | null> {
  const database = db ?? (await getDb());
  await ensureDatabaseIndexGroup(database, "staff-invitations");
  const record = await database
    .collection<StaffInvitationRecord>("staffInvitations")
    .findOne({ _id: invitationId(userId), status: "pending" });
  return record ? summarize(record) : null;
}

/**
 * Setting the password from an invitation proves mailbox control at the address
 * the Owner supplied, which is the same guarantee a separate verification link
 * gives. Consuming the invitation here is what lets one email carry the whole
 * activation, and only accounts with a pending invitation are ever verified.
 */
export async function completeStaffInvitation(
  userId: string,
  db?: Db,
): Promise<StaffInvitationSummary | null> {
  const database = db ?? (await getDb());
  await ensureDatabaseIndexGroup(database, "staff-invitations");
  const invitations = database.collection<StaffInvitationRecord>("staffInvitations");
  const record = await invitations.findOne({ _id: invitationId(userId), status: "pending" });
  if (!record) return null;

  const now = new Date();
  await database
    .collection("user")
    .updateOne(userFilter(userId), { $set: { emailVerified: true } });
  const updated = await invitations.findOneAndUpdate(
    { _id: invitationId(userId), status: "pending" },
    { $set: { status: "accepted", acceptedAt: now, updatedAt: now } },
    { returnDocument: "after" },
  );
  await writeAuditEntry(
    {
      actorUserId: userId,
      targetUserId: userId,
      action: "staff.invitation.accepted",
      requestedRole: record.role,
      outcome: "success",
    },
    database,
  );
  return updated ? { ...summarize(updated), status: "accepted" } : summarize(record);
}

export async function listStaffInvitations(
  userIds: string[],
  db?: Db,
): Promise<Map<string, StaffInvitationSummary>> {
  if (userIds.length === 0) return new Map();
  const database = db ?? (await getDb());
  await ensureDatabaseIndexGroup(database, "staff-invitations");
  const records = await database
    .collection<StaffInvitationRecord>("staffInvitations")
    .find({ gymId: GYM_ID, userId: { $in: userIds } })
    .toArray();
  return new Map(records.map((record) => [record.userId, summarize(record)]));
}

export async function getStaffInvitation(
  userId: string,
  db?: Db,
): Promise<StaffInvitationSummary | null> {
  const database = db ?? (await getDb());
  await ensureDatabaseIndexGroup(database, "staff-invitations");
  const record = await database
    .collection<StaffInvitationRecord>("staffInvitations")
    .findOne({ _id: invitationId(userId) });
  return record ? summarize(record) : null;
}

export async function auditBlockedInvitationAction(
  actorUserId: string,
  targetUserId: string,
  reason: string,
  db?: Db,
): Promise<void> {
  const database = db ?? (await getDb());
  await writeAuditEntry(
    {
      actorUserId,
      targetUserId,
      action: "staff.invitation.blocked",
      changedSections: [reason],
      outcome: "blocked",
    },
    database,
  );
}
