import "server-only";
import { randomUUID } from "node:crypto";
import { symmetricDecrypt } from "better-auth/crypto";
import { ObjectId, type Db, type Document } from "mongodb";
import {
  GYM_ID,
  authUserIdFilter,
  writeAuditEntry,
  type AuthRole,
} from "@/server/identity";

/**
 * The roles whose second factor is a genuine authenticator enrolment, and
 * therefore the only roles this procedure will ever touch. A member account is
 * out of scope by construction, so a mistyped address cannot strip a factor.
 */
const RECOVERABLE_ROLES: readonly AuthRole[] = ["Owner", "Administrator"];

/** Password material is never copied; the sealed enrolment is, because it is the only way back. */
const CREDENTIAL_FIELDS = ["hash", "salt", "password"] as const;

export type RecoveryInspection =
  | { kind: "ok"; subject: RecoverySubject }
  | { kind: "refused"; code: RefusalCode; message: string };

export type RefusalCode =
  | "NOT_FOUND"
  | "AMBIGUOUS"
  | "NOT_PRIVILEGED"
  | "SUSPENDED"
  | "NO_ENROLMENT";

export type RecoverySubject = {
  userId: string;
  email: string;
  role: AuthRole;
  twoFactorEnabled: boolean;
  enrolmentId: string | null;
  enrolmentVerified: boolean;
  /** A row whose secret no configured key can decrypt is unusable, not merely inconvenient. */
  enrolmentReadable: boolean;
  failedAttempts: number;
  lockedUntil: Date | null;
  rawEnrolment: Document | null;
};

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * A wrong key makes xchacha20poly1305 fail the tag check, and an unavailable key
 * list fails outright, so every failure mode is a throw. Only the boolean is
 * ever returned: the plaintext secret must not reach a log, a terminal or a file.
 */
export async function secretDecrypts(
  stored: unknown,
  keys: readonly string[],
): Promise<boolean> {
  if (typeof stored !== "string" || stored.length === 0) return false;
  for (const key of keys) {
    if (!key) continue;
    try {
      const decrypted = await symmetricDecrypt({ key, data: stored });
      if (/^[A-Za-z0-9]{32}$/.test(decrypted)) return true;
    } catch {
      // This candidate is not the key that sealed the enrolment.
    }
  }
  return false;
}

export function recoverySigningKeys(
  env: Record<string, string | undefined> = process.env,
): string[] {
  const listed = env.BETTER_AUTH_SECRETS?.split(",") ?? [];
  return [env.BETTER_AUTH_SECRET, ...listed].map((value) => value?.trim() ?? "").filter(Boolean);
}

export async function inspectTwoFactorRecovery(
  db: Db,
  email: string,
  keys: readonly string[] = recoverySigningKeys(),
): Promise<RecoveryInspection> {
  const normalized = email.trim().toLowerCase();
  if (!normalized) {
    return { kind: "refused", code: "NOT_FOUND", message: "An account email address is required." };
  }

  const matches = await db
    .collection<Document>("user")
    .find({ email: new RegExp(`^${escapeRegex(normalized)}$`, "i") })
    .limit(2)
    .toArray();
  if (matches.length === 0) {
    return { kind: "refused", code: "NOT_FOUND", message: "No account holds that email address." };
  }
  if (matches.length > 1 || matches[0].email !== normalized) {
    return {
      kind: "refused",
      code: "AMBIGUOUS",
      message: "More than one account, or an address that differs only by case, matches that email.",
    };
  }

  const user = matches[0];
  const userId = String(user._id);
  const assignment = await db
    .collection<{ role: AuthRole; suspendedAt?: Date }>("roleAssignments")
    .findOne({ gymId: GYM_ID, userId });
  if (!assignment || !RECOVERABLE_ROLES.includes(assignment.role)) {
    return {
      kind: "refused",
      code: "NOT_PRIVILEGED",
      message: "This procedure only resets an authenticator enrolment for an Owner or Administrator.",
    };
  }
  if (assignment.suspendedAt instanceof Date) {
    return {
      kind: "refused",
      code: "SUSPENDED",
      message: "The account is suspended. Restore its access before re-enrolling a second factor.",
    };
  }

  const enrolment = await db
    .collection<Document>("twoFactor")
    .findOne({ userId: authUserIdFilter(userId) } as Document);

  if (!enrolment && user.twoFactorEnabled !== true) {
    return {
      kind: "refused",
      code: "NO_ENROLMENT",
      message: "The account has no second factor to reset; sign in with the password and enrol normally.",
    };
  }

  return {
    kind: "ok",
    subject: {
      userId,
      email: normalized,
      role: assignment.role,
      twoFactorEnabled: user.twoFactorEnabled === true,
      enrolmentId: enrolment ? String(enrolment._id ?? "") : null,
      enrolmentVerified: enrolment?.verified === true,
      enrolmentReadable: await secretDecrypts(enrolment?.secret, keys),
      failedAttempts:
        typeof enrolment?.failedVerificationCount === "number" ? enrolment.failedVerificationCount : 0,
      lockedUntil: enrolment?.lockedUntil instanceof Date ? enrolment.lockedUntil : null,
      rawEnrolment: enrolment ?? null,
    },
  };
}

export type RecoveryBackup = {
  schema: "lamar-2fa-recovery-backup/v1";
  requestId: string;
  createdAt: string;
  gymId: string;
  userId: string;
  email: string;
  role: AuthRole;
  userFields: { twoFactorEnabled: boolean };
  enrolment: Document | null;
};

/**
 * Only what the reset alters is snapshotted. The password hash and salt are
 * deliberately excluded — they are never written here, so the backup file cannot
 * become a credential dump in exchange for a rollback that would not need them.
 */
export function buildRecoveryBackup(subject: RecoverySubject): RecoveryBackup {
  const enrolment = subject.rawEnrolment
    ? Object.fromEntries(
        Object.entries(subject.rawEnrolment).filter(
          ([field]) => !CREDENTIAL_FIELDS.includes(field as (typeof CREDENTIAL_FIELDS)[number]),
        ),
      )
    : null;
  return {
    schema: "lamar-2fa-recovery-backup/v1",
    requestId: randomUUID(),
    createdAt: new Date().toISOString(),
    gymId: GYM_ID,
    userId: subject.userId,
    email: subject.email,
    role: subject.role,
    userFields: { twoFactorEnabled: subject.twoFactorEnabled },
    enrolment,
  };
}

export type RecoveryResult = {
  requestId: string;
  deletedEnrolments: number;
  flagCleared: boolean;
  revokedSessions: number;
  backup: RecoveryBackup;
};

/**
 * Clears one account's authenticator enrolment and nothing else. The delete is
 * always scoped to the resolved user id, so no statement in here can reach
 * another account, and the role assignment is never read for writing.
 */
export async function resetTwoFactorEnrollment(
  db: Db,
  subject: RecoverySubject,
  options: { revokeSessions?: boolean } = {},
): Promise<RecoveryResult> {
  const backup = buildRecoveryBackup(subject);
  const userIdFilter = authUserIdFilter(subject.userId);
  try {
    await writeAuditEntry(
      {
        actorUserId: null,
        targetUserId: subject.userId,
        action: "auth.mfa.recovery.attempted",
        requestId: backup.requestId,
        changedSections: ["twoFactorEnrollment"],
      },
      db,
    );

    const deleted = await db
      .collection("twoFactor")
      .deleteMany({ userId: userIdFilter } as Document);

    const cleared = await db
      .collection("user")
      .updateOne(
        { _id: backupUserIdFilter(subject.userId), email: subject.email } as Document,
        { $set: { twoFactorEnabled: false } },
      );

    let revokedSessions = 0;
    if (options.revokeSessions) {
      const sessions = await db
        .collection("session")
        .deleteMany({ userId: userIdFilter } as Document);
      revokedSessions = sessions.deletedCount ?? 0;
    }

    // No sign-in challenge is deleted. Better Auth's two-factor rows are
    // indistinguishable from an email-verification or password-reset row in the
    // same collection, and a challenge that outlives the enrolment it was raised
    // for cannot be completed anyway: it expires on its own.

    await writeAuditEntry(
      {
        actorUserId: null,
        targetUserId: subject.userId,
        action: "auth.mfa.recovery.succeeded",
        outcome: "success",
        requestId: backup.requestId,
        changedSections: ["twoFactorEnrollment", ...(options.revokeSessions ? ["sessions"] : [])],
      },
      db,
    );

    return {
      requestId: backup.requestId,
      deletedEnrolments: deleted.deletedCount ?? 0,
      flagCleared: cleared.modifiedCount > 0 || cleared.matchedCount > 0,
      revokedSessions,
      backup,
    };
  } catch (error) {
    await writeAuditEntry(
      {
        actorUserId: null,
        targetUserId: subject.userId,
        action: "auth.mfa.recovery.failed",
        outcome: "failure",
        requestId: backup.requestId,
        changedSections: ["twoFactorEnrollment"],
      },
      db,
    ).catch(() => undefined);
    throw error;
  }
}

function backupUserIdFilter(userId: string): string | ObjectId {
  return /^[a-f\d]{24}$/i.test(userId) ? new ObjectId(userId) : userId;
}
