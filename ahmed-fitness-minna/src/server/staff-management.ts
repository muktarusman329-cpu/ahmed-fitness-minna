import "server-only";
import type { Document, Db } from "mongodb";
import { AUTH_PERMISSIONS, type AuthPermission } from "@/lib/auth-permissions";
import { hasPermission, type AuthActor } from "@/lib/authorization";
import { getDb } from "@/lib/mongodb";
import {
  GYM_ID,
  type RoleAssignment,
  writeAuditEntry,
} from "@/server/identity";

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
  }));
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
