import "server-only";
import { MAX_TRUSTED_PROXY_HOPS, parseTrustedProxyCidrs } from "@/lib/proxy-config";

const MIN_SECRET_LENGTH = 32;

function validateHttpsUrl(name: string, value: string, problems: string[]): void {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    problems.push(`${name} must be a valid absolute URL.`);
    return;
  }
  if (url.protocol !== "https:") {
    problems.push(`${name} must use HTTPS in production.`);
  }
}

type ConfigurationEnv = {
  NODE_ENV?: string;
  NEXT_PUBLIC_SITE_URL?: string;
  BETTER_AUTH_URL?: string;
  BETTER_AUTH_SECRET?: string;
  TRUSTED_PROXY_HOPS?: string;
  TRUSTED_PROXY_CIDRS?: string;
  SMTP_HOST?: string;
  SMTP_PORT?: string;
  SMTP_USER?: string;
  SMTP_PASSWORD?: string;
  SMTP_PASS?: string;
  SMTP_FROM?: string;
  SMTP_FROM_EMAIL?: string;
  SMTP_FROM_NAME?: string;
};

/**
 * Fails closed at server startup when production URLs or the auth secret are
 * missing or unusable. There is deliberately no localhost fallback.
 */
export function assertProductionConfiguration(
  env: ConfigurationEnv = process.env,
): void {
  if (env.NODE_ENV !== "production") return;

  const problems: string[] = [];
  const siteUrl = env.NEXT_PUBLIC_SITE_URL?.trim();
  const authUrl = env.BETTER_AUTH_URL?.trim();
  const secret = env.BETTER_AUTH_SECRET;

  if (!siteUrl) {
    problems.push("NEXT_PUBLIC_SITE_URL is required.");
  } else {
    validateHttpsUrl("NEXT_PUBLIC_SITE_URL", siteUrl, problems);
  }

  if (!authUrl) {
    problems.push("BETTER_AUTH_URL is required.");
  } else {
    validateHttpsUrl("BETTER_AUTH_URL", authUrl, problems);
  }

  if (!secret) {
    problems.push("BETTER_AUTH_SECRET is required.");
  } else if (secret.length < MIN_SECRET_LENGTH) {
    problems.push(
      `BETTER_AUTH_SECRET must be at least ${MIN_SECRET_LENGTH} characters.`,
    );
  }

  // Proxy topology is never guessed. An operator must declare either zero
  // (no proxy; forwarded headers are ignored) or a hop count plus the proxy
  // CIDRs that Better Auth is allowed to trust.
  const hopsRaw = env.TRUSTED_PROXY_HOPS?.trim();
  if (!hopsRaw) {
    problems.push(
      "TRUSTED_PROXY_HOPS must be set explicitly (use 0 only when no reverse proxy is present).",
    );
  } else {
    const hops = Number(hopsRaw);
    if (!Number.isSafeInteger(hops) || hops < 0 || hops > MAX_TRUSTED_PROXY_HOPS) {
      problems.push(
        `TRUSTED_PROXY_HOPS must be an integer from 0 to ${MAX_TRUSTED_PROXY_HOPS}.`,
      );
    } else if (hops > 0) {
      const cidrs = env.TRUSTED_PROXY_CIDRS?.trim();
      if (!cidrs) {
        problems.push(
          "TRUSTED_PROXY_CIDRS is required when TRUSTED_PROXY_HOPS is greater than 0.",
        );
      } else {
        try {
          parseTrustedProxyCidrs(cidrs);
        } catch {
          problems.push(
            "TRUSTED_PROXY_CIDRS must contain only valid IPv4/IPv6 addresses or CIDR ranges.",
          );
        }
      }
    } else if (env.TRUSTED_PROXY_CIDRS?.trim()) {
      problems.push(
        "TRUSTED_PROXY_CIDRS must be empty when TRUSTED_PROXY_HOPS is 0.",
      );
    }
  }

  // Production always enforces email verification, so mail delivery is part of
  // the startup contract. Never silently disable verification instead.
  const smtpHost = env.SMTP_HOST?.trim();
  const smtpPort = Number(env.SMTP_PORT);
  const smtpUser = env.SMTP_USER?.trim();
  const smtpPassword = env.SMTP_PASSWORD || env.SMTP_PASS;
  const smtpFrom = env.SMTP_FROM?.trim() || env.SMTP_FROM_EMAIL?.trim();
  if (!smtpHost) problems.push("SMTP_HOST is required in production for email verification.");
  if (!Number.isInteger(smtpPort) || smtpPort < 1 || smtpPort > 65535) {
    problems.push("SMTP_PORT must be a valid TCP port in production.");
  }
  if (!smtpUser) problems.push("SMTP_USER is required in production for email verification.");
  if (!smtpPassword) {
    problems.push("SMTP_PASSWORD is required in production for email verification.");
  }
  if (!smtpFrom) problems.push("SMTP_FROM is required in production for email verification.");

  if (problems.length > 0) {
    throw new Error(
      [
        "Production configuration is invalid. The server will not start:",
        ...problems.map((problem) => `- ${problem}`),
        "Localhost fallbacks are disabled in production. See .env.example.",
      ].join("\n"),
    );
  }
}
