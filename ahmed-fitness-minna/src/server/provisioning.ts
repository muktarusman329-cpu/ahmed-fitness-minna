import "server-only";
import { randomBytes } from "node:crypto";
import { getAuth, getAuthBaseURL } from "@/lib/auth";
import { assertEmailDeliveryConfigured } from "@/lib/auth-email";
import { getDb } from "@/lib/mongodb";
import {
  assignRole,
  GYM_ID,
  getRoleAssignment,
  writeAuditEntry,
  type AuthPermission,
  type AuthRole,
  type AuditAction,
} from "@/server/identity";

type ProvisionInput = {
  name: string;
  email: string;
  role: AuthRole;
  permissions?: AuthPermission[];
  actorUserId: string;
};

export async function provisionUser({
  name,
  email,
  role,
  permissions = [],
  actorUserId,
}: ProvisionInput): Promise<{ userId: string }> {
  if (role === "Owner") {
    throw new Error("Owner accounts can only be created by the bootstrap process.");
  }

  assertEmailDeliveryConfigured();
  const db = await getDb();
  const normalizedEmail = email.trim().toLowerCase();
  const userCollection = db.collection("user");

  const actionPrefix = role === "Member" ? "member" : "staff";
  const attemptedAction = `${actionPrefix}.account.create.attempted` as AuditAction;
  const failedAction = `${actionPrefix}.account.create.failed` as AuditAction;
  const succeededAction = `${actionPrefix}.account.create.succeeded` as AuditAction;
  const requestedPermissions = [...new Set(permissions)].sort();
  const existingUser = await userCollection.findOne(
    { email: normalizedEmail },
    { projection: { _id: 1, name: 1 } },
  );
  const userId = existingUser ? String(existingUser._id) : undefined;
  await writeAuditEntry(
    {
      actorUserId,
      action: attemptedAction,
      ...(userId ? { targetUserId: userId } : {}),
      requestedRole: role,
      requestedPermissions,
    },
    db,
  );

  let provisionedUserId = userId;
  try {
    if (existingUser && provisionedUserId) {
      const assignment = await getRoleAssignment(provisionedUserId, db);
      const alreadyProvisioned =
        existingUser.name === name.trim() &&
        assignment?.role === role &&
        assignment.assignedBy === actorUserId &&
        samePermissions(assignment.permissions ?? [], requestedPermissions);
      const previousFailure = await db.collection("auditLogs").findOne({
        gymId: GYM_ID,
        actorUserId,
        targetUserId: provisionedUserId,
        action: failedAction,
        requestedRole: role,
        requestedPermissions,
      });
      const safeToResume =
        previousFailure !== null &&
        existingUser.name === name.trim() &&
        (!assignment ||
          (assignment.role === "Member" && assignment.assignedBy === null));

      if (!alreadyProvisioned && !safeToResume) {
        throw new Error("An account already exists for this email address.");
      }
    } else {
      const result = await getAuth().api.signUpEmail({
        body: {
          name: name.trim(),
          email: normalizedEmail,
          password: randomBytes(48).toString("base64url"),
        },
      });
      provisionedUserId = result.user.id;
      const storedUser = await userCollection.findOne(
        { email: normalizedEmail },
        { projection: { _id: 1 } },
      );
      if (!storedUser || String(storedUser._id) !== result.user.id) {
        throw new Error("Account creation did not produce a new user.");
      }
      provisionedUserId = result.user.id;
    }

    if (!provisionedUserId) throw new Error("Account provisioning produced no user ID.");
    const currentAssignment = await getRoleAssignment(provisionedUserId, db);
    if (
      currentAssignment?.role !== role ||
      currentAssignment.assignedBy !== actorUserId ||
      !samePermissions(currentAssignment.permissions, requestedPermissions)
    ) {
      await assignRole(provisionedUserId, role, requestedPermissions, actorUserId, db);
    }

    await getAuth().api.requestPasswordReset({
      body: {
        email: normalizedEmail,
        redirectTo: new URL(
          "/reset-password",
          getAuthBaseURL(),
        ).toString(),
      },
    });

    await writeAuditEntry(
      {
        actorUserId,
        targetUserId: provisionedUserId,
        action: succeededAction,
        requestedRole: role,
        requestedPermissions,
      },
      db,
    );
    return { userId: provisionedUserId };
  } catch (error) {
    if (!provisionedUserId) {
      try {
        const partialUser = await userCollection.findOne(
          { email: normalizedEmail, name: name.trim() },
          { projection: { _id: 1 } },
        );
        if (partialUser) provisionedUserId = String(partialUser._id);
      } catch (recoveryError) {
        console.error(
          "Could not identify a partially provisioned account:",
          recoveryError instanceof Error ? recoveryError.name : "UnknownError",
        );
      }
    }

    try {
      await writeAuditEntry(
        {
          actorUserId,
          action: failedAction,
          ...(provisionedUserId ? { targetUserId: provisionedUserId } : {}),
          requestedRole: role,
          requestedPermissions,
        },
        db,
      );
    } catch (auditError) {
      console.error(
        "Could not record account provisioning failure:",
        auditError instanceof Error ? auditError.name : "UnknownError",
      );
    }
    throw error;
  }
}

function samePermissions(left: AuthPermission[] | undefined, right: AuthPermission[]): boolean {
  const a = [...new Set(left ?? [])].sort();
  const b = [...new Set(right)].sort();
  return a.length === b.length && a.every((permission, index) => permission === b[index]);
}
