import "server-only";
import { createHmac, randomUUID } from "node:crypto";
import { getClientIpOrNull } from "@/lib/proxy-config";
import { writeAuditEntry, type AuditAction, type AuditEntry } from "@/server/identity";

/** Correlation identifier for one inbound request. */
export function createRequestId(): string {
  return randomUUID();
}

function auditIdentifierSecret(): string {
  const configured = process.env.BETTER_AUTH_SECRET;
  if (process.env.NODE_ENV === "production" && !configured) {
    throw new Error("BETTER_AUTH_SECRET is required for security audit identifiers.");
  }
  return configured ?? "local-development-security-audit-key";
}

/**
 * Correlation hash for an email/identifier. Audits never store the raw value,
 * and the hash is domain-separated from login-throttle keys.
 */
export function hashAuditIdentifier(identifier: string): string {
  return createHmac("sha256", auditIdentifierSecret())
    .update(`audit-identifier\0${identifier.trim().toLowerCase()}`)
    .digest("hex");
}

export type SecurityAuditInput = {
  action: AuditAction;
  outcome: "success" | "failure" | "blocked";
  requestId: string;
  actorUserId?: string | null;
  targetUserId?: string;
  identifierHash?: string;
  headers: Headers;
};

/**
 * Writes an authentication/security audit entry without ever accepting a
 * password, token, cookie or arbitrary request body. Audit failure must never
 * break the authentication response, so errors are logged by name only.
 */
export async function recordSecurityAudit(input: SecurityAuditInput): Promise<void> {
  const entry: Omit<AuditEntry, "_id" | "gymId" | "occurredAt"> = {
    actorUserId: input.actorUserId ?? null,
    action: input.action,
    outcome: input.outcome,
    requestId: input.requestId,
    ...(input.targetUserId ? { targetUserId: input.targetUserId } : {}),
    ...(input.identifierHash ? { identifierHash: input.identifierHash } : {}),
  };

  const ipAddress = getClientIpOrNull(input.headers);
  if (ipAddress) entry.ipAddress = ipAddress;

  try {
    await writeAuditEntry(entry);
  } catch (error) {
    console.error(
      "Security audit write failed:",
      error instanceof Error ? error.name : "UnknownError",
    );
  }
}
