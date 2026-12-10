import "server-only";
import {
  ObjectId,
  type Document,
  type Db,
} from "mongodb";
import { AUTH_PERMISSIONS, type AuthPermission } from "@/lib/auth-permissions";
import { hasPermission, type AuthActor } from "@/lib/authorization";
import { getDb } from "@/lib/mongodb";
import {
  GYM_ID,
  setAccountSuspension,
  type RoleAssignment,
  writeAuditEntry,
} from "@/server/identity";
import {
  auditBlockedInvitationAction,
  listStaffInvitations,
  type StaffInvitationSummary,
} from "@/server/staff-invitations";
import { sendStaffActivationInvitation } from "@/server/provisioning";

type StaffRow = {
  userId: string;
  role: "Owner" | "Administrator" | "Trainer" | "Reception";
  permissions?: AuthPermission[];
  suspendedAt?: Date;
  assignedAt?: Date;
  authUser: {
    name: string;
    email: string;
    image?: string | null;
    emailVerified?: boolean;
    createdAt?: Date;
  };
  trainerProfile?: {
    profilePhotoPath?: string;
  };
};

function isStaffRole(role: RoleAssignment["role"]): role is StaffRow["role"] {
  return role !== "Member";
}

export type StaffDirectoryEntry = {
  userId: string;
  name: string;
  email: string;
  role: StaffRow["role"];
  permissions: AuthPermission[];
  image: string | null;
  accountStatus: "suspended" | "active" | "unverified";
  assignedAt: string | null;
  createdAt: string | null;
  /** Null for accounts created before invitations existed, and for members. */
  invitation: StaffInvitationSummary | null;
  /** Newest audit entry this account produced, for the Owner's watch list. */
  lastActivityAt: string | null;
};

function isOwner(actor: AuthActor): boolean {
  return actor.role === "Owner";
}

function allowedPermissionsForRole(
  role: StaffRow["role"],
  requested: AuthPermission[],
): AuthPermission[] {
  if (role === "Reception") {
    if (requested.length) {
      throw new Error("Reception accounts receive entrance access from their role.");
    }
    return [];
  }
  if (role === "Trainer") {
    if (requested.some((permission) => permission !== "members:private:read")) {
      throw new Error("Trainer accounts can only receive approved member-profile access.");
    }
    return requested;
  }
  return requested;
}

export function validateStaffPermissionAssignment(
  actor: AuthActor,
  role: Exclude<StaffRow["role"], "Owner">,
  requestedPermissions: AuthPermission[],
): AuthPermission[] {
  const uniquePermissions = [...new Set(requestedPermissions)].sort();
  const permissionsForRole = allowedPermissionsForRole(role, uniquePermissions);
  if (
    !isOwner(actor) &&
    permissionsForRole.some((permission) => !actor.permissions.includes(permission))
  ) {
    throw new Error("Administrators cannot grant permissions they do not hold.");
  }
  const knownPermissions = new Set<AuthPermission>(AUTH_PERMISSIONS);
  if (permissionsForRole.some((permission) => !knownPermissions.has(permission))) {
    throw new Error("The permission list contains an unsupported permission.");
  }
  return permissionsForRole;
}

function isPermissionAllowedForRole(
  role: StaffRow["role"],
  permission: AuthPermission,
): boolean {
  if (role === "Reception") return false;
  if (role === "Trainer") return permission === "members:private:read";
  return true;
}

export async function getStaffDirectory(actor: AuthActor, db?: Db): Promise<StaffDirectoryEntry[]> {
  if (!hasPermission(actor, "staff:read")) {
    throw new Error("You do not have permission to view staff.");
  }
  const database = db ?? (await getDb());
  const pipeline: Document[] = [
    { $match: { gymId: GYM_ID, role: { $in: ["Owner", "Administrator", "Trainer", "Reception"] } } },
    {
      $lookup: {
        from: "user",
        let: { linkedUserId: "$userId" },
        pipeline: [
          { $match: { $expr: { $eq: [{ $toString: "$_id" }, "$$linkedUserId"] } } },
          { $project: { _id: 0, name: 1, email: 1, image: 1, emailVerified: 1, createdAt: 1 } },
        ],
        as: "authUser",
      },
    },
    { $unwind: "$authUser" },
    {
      $lookup: {
        from: "trainerProfiles",
        let: { linkedUserId: "$userId" },
        pipeline: [
          {
            $match: {
              $expr: {
                $and: [
                  { $eq: ["$gymId", GYM_ID] },
                  { $eq: ["$userId", "$$linkedUserId"] },
                ],
              },
            },
          },
          { $project: { _id: 0, profilePhotoPath: 1 } },
        ],
        as: "trainerProfile",
      },
    },
    { $unwind: { path: "$trainerProfile", preserveNullAndEmptyArrays: true } },
    { $sort: { assignedAt: -1, userId: 1 } },
    { $limit: 200 },
    {
      $project: {
        _id: 0,
        userId: 1,
        role: 1,
        permissions: 1,
        suspendedAt: 1,
        assignedAt: 1,
        authUser: 1,
        trainerProfile: 1,
      },
    },
  ];
  const rows = await database
    .collection<RoleAssignment>("roleAssignments")
    .aggregate<StaffRow>(pipeline)
    .toArray();
  const userIds = rows.map((row) => row.userId);
  // Invitation state and last activity come from their own collections rather
  // than more $lookups: both are point lookups over an already-bounded list of
  // at most 200 staff accounts, and keeping them out of the pipeline leaves the
  // directory query readable.
  const [invitations, lastActivity] = await Promise.all([
    listStaffInvitations(userIds, database),
    getStaffLastActivity(userIds, database),
  ]);
  return rows.map((row): StaffDirectoryEntry => ({
    userId: row.userId,
    name: row.authUser.name,
    email: row.authUser.email,
    role: row.role,
    permissions: row.permissions ?? [],
    image:
      (row.role === "Trainer" ? row.trainerProfile?.profilePhotoPath : null) ||
      row.authUser.image ||
      null,
    accountStatus: row.suspendedAt ? "suspended" : row.authUser.emailVerified ? "active" : "unverified",
    assignedAt: row.assignedAt?.toISOString() ?? null,
    createdAt: row.authUser.createdAt?.toISOString() ?? null,
    invitation: invitations.get(row.userId) ?? null,
    lastActivityAt: lastActivity.get(row.userId) ?? null,
  }));
}

async function getStaffLastActivity(
  userIds: string[],
  database: Db,
): Promise<Map<string, string>> {
  if (userIds.length === 0) return new Map();
  const rows = await database
    .collection<{ _id: string; lastAt: Date | string | null }>("auditLogs")
    .aggregate<{ _id: string; lastAt: Date | string | null }>([
      { $match: { gymId: GYM_ID, actorUserId: { $in: userIds } } },
      { $group: { _id: "$actorUserId", lastAt: { $max: "$occurredAt" } } },
    ])
    .toArray();
  return new Map(
    rows
      .filter((row): row is { _id: string; lastAt: Date | string } => Boolean(row.lastAt))
      .map((row) => [
        row._id,
        (row.lastAt instanceof Date ? row.lastAt : new Date(row.lastAt)).toISOString(),
      ]),
  );
}

/**
 * Owner-only withdrawal and restoration of staff access. Suspension already
 * deletes the account's sessions, so a receptionist who is signed in at the desk
 * loses the ability to record attendance as soon as this returns.
 */
export async function setStaffAccountStatus(
  actor: AuthActor,
  targetUserId: string,
  suspended: boolean,
  db?: Db,
): Promise<void> {
  const database = db ?? (await getDb());
  const refusal = await findStaffStatusRefusal(actor, targetUserId, database);
  if (refusal) {
    try {
      await writeAuditEntry(
        {
          actorUserId: actor.userId,
          targetUserId,
          action: "staff.account.status.failed",
          changedSections: [refusal],
          outcome: actor.role === "Owner" ? "failure" : "blocked",
        },
        database,
      );
    } catch (auditError) {
      console.error(
        "Staff account status refusal could not be audited:",
        auditError instanceof Error ? auditError.name : "UnknownError",
      );
    }
    throw new Error(refusal);
  }
  // The successful change is audited by setAccountSuspension as
  // account.access.suspended / account.access.restored with this actor.
  await setAccountSuspension(targetUserId, actor.userId, suspended, database);
}

/**
 * The rules live here rather than in the route so any caller — the desk UI, a
 * future import, a script — is refused the same way. Returns the message the
 * Owner should see, or null when the change is allowed.
 */
async function findStaffStatusRefusal(
  actor: AuthActor,
  targetUserId: string,
  database: Db,
): Promise<string | null> {
  if (actor.role !== "Owner") {
    return "Only the owner of this gym can change a staff account's access.";
  }
  if (targetUserId === actor.userId) {
    return "You cannot change your own account status.";
  }
  const assignment = await database
    .collection<RoleAssignment>("roleAssignments")
    .findOne({ gymId: GYM_ID, userId: targetUserId });
  if (!assignment || !isStaffRole(assignment.role)) {
    return "The staff account could not be found.";
  }
  if (assignment.role === "Owner") {
    return "The owner account cannot be changed from staff management.";
  }
  return null;
}

/**
 * Re-sending is the Owner's recovery path for an invitation that lapsed while the
 * account was still unactivated, so an account that already signed up or one that
 * is withdrawn must not receive a link.
 */
export async function resendStaffInvitation(
  actor: AuthActor,
  targetUserId: string,
  db?: Db,
): Promise<StaffInvitationSummary> {
  if (actor.role !== "Owner") {
    await auditBlockedInvitationAction(actor.userId, targetUserId, "not-owner", db).catch(
      () => undefined,
    );
    throw new Error("Only the owner of this gym can send a staff invitation.");
  }
  if (targetUserId === actor.userId) {
    throw new Error("Your own account is already active.");
  }
  const database = db ?? (await getDb());
  const [assignment, account] = await Promise.all([
    database.collection<RoleAssignment>("roleAssignments").findOne({
      gymId: GYM_ID,
      userId: targetUserId,
    }),
    database
      .collection<{ email?: string; emailVerified?: boolean }>("user")
      .findOne(userDocumentFilter(targetUserId), {
        projection: { _id: 0, email: 1, emailVerified: 1 },
      }),
  ]);
  const email = typeof account?.email === "string" ? account.email.trim() : "";
  if (!assignment || !isStaffRole(assignment.role) || assignment.role === "Owner" || !email) {
    throw new Error("The staff account could not be found.");
  }
  if (assignment.suspendedAt) {
    throw new Error("This account is not active. Reactivate it before sending an invitation.");
  }
  if (account?.emailVerified === true) {
    throw new Error(
      "This account is already activated. Ask the person to use “Forgot password?” instead.",
    );
  }
  return sendStaffActivationInvitation({
    userId: targetUserId,
    email,
    role: assignment.role,
    actorUserId: actor.userId,
    db: database,
  });
}

/** Staff user documents carry either a string id or an ObjectId. */
function userDocumentFilter(userId: string): Record<string, unknown> {
  return { _id: /^[a-f\d]{24}$/i.test(userId) ? new ObjectId(userId) : userId };
}

export async function updateStaffPermissions(
  actor: AuthActor,
  targetUserId: string,
  requestedPermissions: AuthPermission[],
  db?: Db,
): Promise<void> {
  if (!hasPermission(actor, "staff:write")) {
    throw new Error("You do not have permission to manage staff permissions.");
  }
  if (targetUserId === actor.userId) {
    throw new Error("You cannot change your own permissions.");
  }
  const database = db ?? (await getDb());
  const assignments = database.collection<RoleAssignment>("roleAssignments");
  const target = await assignments.findOne({ gymId: GYM_ID, userId: targetUserId });
  if (!target || !isStaffRole(target.role)) {
    throw new Error("The staff account could not be found.");
  }
  const targetRole = target.role;
  if (targetRole === "Owner") {
    throw new Error("Owner permissions cannot be changed through staff management.");
  }

  const assignablePermissions = validateStaffPermissionAssignment(
    actor,
    targetRole,
    requestedPermissions,
  );
  const preservedPermissions = isOwner(actor)
    ? []
    : (target.permissions ?? []).filter(
        (permission) =>
          !actor.permissions.includes(permission) &&
          isPermissionAllowedForRole(targetRole, permission),
      );
  const permissionsForRole = [...new Set([...assignablePermissions, ...preservedPermissions])].sort();

  const changedSections = [...new Set([...(target.permissions ?? []), ...permissionsForRole])].sort();
  await writeAuditEntry({
    actorUserId: actor.userId,
    targetUserId,
    action: "staff.permissions.update.attempted",
    requestedPermissions: permissionsForRole,
    changedSections,
  }, database);
  try {
    const updated = await assignments.updateOne(
      { gymId: GYM_ID, userId: targetUserId, role: target.role },
      { $set: { permissions: permissionsForRole, updatedAt: new Date() } },
    );
    if (!updated.matchedCount) throw new Error("The staff permission update could not be saved.");
    await writeAuditEntry({
      actorUserId: actor.userId,
      targetUserId,
      action: "staff.permissions.update.succeeded",
      requestedPermissions: permissionsForRole,
      changedSections,
    }, database);
  } catch (error) {
    try {
      await writeAuditEntry({
        actorUserId: actor.userId,
        targetUserId,
        action: "staff.permissions.update.failed",
        requestedPermissions: permissionsForRole,
        changedSections,
      }, database);
    } catch (auditError) {
      console.error(
        "Staff permission failure audit could not be written:",
        auditError instanceof Error ? auditError.name : "UnknownError",
      );
    }
    throw error;
  }
}

export function getAssignablePermissions(
  actor: AuthActor,
  role: "Administrator" | "Trainer" | "Reception",
): AuthPermission[] {
  const relevant: AuthPermission[] =
    role === "Reception"
      ? []
      : role === "Trainer"
        ? ["members:private:read"]
        : [...AUTH_PERMISSIONS];
  if (isOwner(actor)) return [...relevant];
  return relevant.filter((permission) => actor.permissions.includes(permission));
}
