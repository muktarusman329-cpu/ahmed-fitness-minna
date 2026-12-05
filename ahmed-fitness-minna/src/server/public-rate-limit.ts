import "server-only";
import { createHash } from "node:crypto";
import { getClientIp } from "@/lib/proxy-config";

export type PublicVisitorKey = {
  subject: string;
  attributed: boolean;
};

/**
 * Rate-limit subject for unauthenticated endpoints.
 *
 * A real client IP is used whenever the deployment has declared a trusted proxy
 * chain. When it has not, all visitors must not collapse into one shared bucket
 * (one bot would lock the public form for everyone), so the subject is derived
 * from stable request headers instead. That fallback is deliberately
 * best-effort: callers must also apply a capped global bucket because headers
 * can be rotated by an attacker.
 */
export function getPublicVisitorKey(headers: Headers): PublicVisitorKey {
  const ip = getClientIp(headers);
  if (ip !== "unattributed") {
    return { subject: `ip:${ip}`, attributed: true };
  }

  const fingerprint = [
    headers.get("user-agent") ?? "",
    headers.get("accept-language") ?? "",
    headers.get("sec-ch-ua") ?? "",
  ].join("\0");
  const digest = createHash("sha256").update(fingerprint).digest("hex").slice(0, 32);
  return { subject: `visitor:${digest}`, attributed: false };
}
