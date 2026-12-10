import type { AuthPermission, AuthRole } from "@/server/identity";

export type AuthActor = {
  userId: string;
  name: string;
  email: string;
  role: AuthRole;
  permissions: AuthPermission[];
  twoFactorEnabled: boolean;
  /**
   * Left undefined where the environment does not enforce verification, so a
   * gate can never lock an account out over a value it was never given.
   */
  emailVerified?: boolean;
  twoFactorMethod?: "totp" | "otp" | null;
  image?: string | null;
};

export const STAFF_PROVISIONING_ROLES = ["Administrator", "Trainer", "Reception"] as const;

export function hasVerifiedEmail(
  actor: AuthActor,
  emailVerificationEnabled = true,
): boolean {
  if (!emailVerificationEnabled) return true;
  return actor.emailVerified !== false;
}

export function hasSatisfiedRoleMfa(
  actor: AuthActor,
  mfaEnforcementEnabled = true,
): boolean {
  if (!mfaEnforcementEnabled) return true;
  if (actor.role !== "Owner" && actor.role !== "Administrator") return true;
  // An email-code enrolment raises `twoFactorEnabled` without ever creating an
  // authenticator row, and a member promoted to staff arrives here that way.
  // Privileged access therefore keys off the enrolled method, not the flag.
  if (actor.twoFactorMethod === undefined) return actor.twoFactorEnabled;
  return actor.twoFactorMethod === "totp";
}

export function isAccountSuspended(suspendedAt: unknown): boolean {
  return suspendedAt !== null && suspendedAt !== undefined;
}

export function hasPermission(actor: AuthActor, permission: AuthPermission): boolean {
  if (actor.role === "Owner") return true;
  if (actor.role === "Administrator") {
    return (
      actor.permissions.includes(permission) ||
      (permission === "settings:read" && actor.permissions.includes("settings:write")) ||
      (permission === "members:read" &&
        (actor.permissions.includes("members:update") ||
          actor.permissions.includes("members:suspend") ||
          actor.permissions.includes("members:private:read"))) ||
      (permission === "trainers:read" && actor.permissions.includes("trainers:write")) ||
      (permission === "staff:read" && actor.permissions.includes("staff:write")) ||
      (permission === "membership-plans:read" &&
        actor.permissions.includes("membership-plans:write")) ||
      (permission === "subscriptions:read" && actor.permissions.includes("subscriptions:manage"))
    );
  }
  if (actor.role === "Trainer") {
    return (
      permission === "members:read" ||
      permission === "trainers:read" ||
      actor.permissions.includes(permission)
    );
  }
  if (actor.role === "Reception") return permission === "attendance:verify";
  return false;
}

export async function canAccessMemberWith(
  actor: AuthActor,
  memberUserId: string,
  isAssigned: (trainerUserId: string, assignedMemberUserId: string) => Promise<boolean>,
): Promise<boolean> {
  if (actor.role === "Owner") return true;
  if (actor.role === "Member") return actor.userId === memberUserId;
  if (actor.role === "Administrator") return hasPermission(actor, "members:read");
  if (actor.role === "Trainer" && hasPermission(actor, "members:read")) {
    return isAssigned(actor.userId, memberUserId);
  }
  return false;
}
