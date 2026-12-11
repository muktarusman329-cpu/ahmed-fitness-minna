import "server-only";
import { MAX_TRUSTED_PROXY_HOPS, parseTrustedProxyCidrs } from "@/lib/proxy-config";

const MIN_SECRET_LENGTH = 32;

/**
 * One offending variable plus the instruction that fixes it. Messages name the
 * variable and never echo its value, so the report is safe to paste into a
 * ticket or a build log.
 */
export type ConfigurationProblem = {
  variable: string;
  message: string;
};

type ConfigurationEnv = {
  NODE_ENV?: string;
  NEXT_PUBLIC_SITE_URL?: string;
  BETTER_AUTH_URL?: string;
  BETTER_AUTH_SECRET?: string;
  MONGODB_URI?: string;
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

function validateHttpsUrl(name: string, value: string, problems: ConfigurationProblem[]): void {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    problems.push({
      variable: name,
      message: `${name} must be a valid absolute URL. Set the full origin of this deployment, for example https://your-service.onrender.com.`,
    });
    return;
  }
  if (url.protocol !== "https:") {
    problems.push({
      variable: name,
      message: `${name} must use HTTPS in production. Copy the https:// URL from your hosting dashboard; plain http:// is rejected.`,
    });
  }
}

/**
 * Collects every reason this environment cannot run in production, in one pass,
 * so an operator fixes all of them before redeploying instead of discovering
 * them one startup at a time.
 */
export function collectProductionConfigProblems(
  env: ConfigurationEnv = process.env,
): ConfigurationProblem[] {
  if (env.NODE_ENV !== "production") return [];

  const problems: ConfigurationProblem[] = [];
  const siteUrl = env.NEXT_PUBLIC_SITE_URL?.trim();
  const authUrl = env.BETTER_AUTH_URL?.trim();
  const secret = env.BETTER_AUTH_SECRET;
  const mongoUri = env.MONGODB_URI?.trim();

  if (!siteUrl) {
    problems.push({
      variable: "NEXT_PUBLIC_SITE_URL",
      message:
        "NEXT_PUBLIC_SITE_URL is required. Set the public HTTPS origin of this deployment without a trailing slash.",
    });
  } else {
    validateHttpsUrl("NEXT_PUBLIC_SITE_URL", siteUrl, problems);
  }

  if (!authUrl) {
    problems.push({
      variable: "BETTER_AUTH_URL",
      message:
        "BETTER_AUTH_URL is required. Set it to the same public HTTPS origin as NEXT_PUBLIC_SITE_URL; Better Auth uses it for absolute links and OAuth redirects.",
    });
  } else {
    validateHttpsUrl("BETTER_AUTH_URL", authUrl, problems);
  }

  if (!secret) {
    problems.push({
      variable: "BETTER_AUTH_SECRET",
      message:
        'BETTER_AUTH_SECRET is required. Generate one with: node -e "console.log(require(\'node:crypto\').randomBytes(32).toString(\'base64url\'))" and store it only in your host\'s secret settings.',
    });
  } else if (secret.length < MIN_SECRET_LENGTH) {
    problems.push({
      variable: "BETTER_AUTH_SECRET",
      message: `BETTER_AUTH_SECRET must be at least ${MIN_SECRET_LENGTH} characters. Generate a fresh value rather than padding the current one.`,
    });
  }

  // The server starts without this and then fails every request, so it is
  // reported at startup instead of at the first database call.
  if (!mongoUri) {
    problems.push({
      variable: "MONGODB_URI",
      message:
        "MONGODB_URI is required. Set the connection string of a reachable MongoDB deployment, for example a MongoDB Atlas cluster. Render does not host MongoDB itself.",
    });
  }

  // Proxy topology is never guessed. An operator must declare either zero
  // (no proxy; forwarded headers are ignored) or a hop count plus the CIDRs of
  // every proxy that appends to X-Forwarded-For. Attribution walks the chain
  // from the right and skips only those CIDRs, so the hop count is a gate that
  // switches trust on, not an index into the chain.
  const hopsRaw = env.TRUSTED_PROXY_HOPS?.trim();
  if (!hopsRaw) {
    problems.push({
      variable: "TRUSTED_PROXY_HOPS",
      message:
        "TRUSTED_PROXY_HOPS must be set explicitly. Use 0 only when the app receives connections directly with no reverse proxy. A hosted deployment needs 1 or more: the value declares that a proxy chain exists and must be validated. On Render's default *.onrender.com URL a request passes through Cloudflare, then Render's proxy, then an internal Render hop, so set 3 and list those ranges in TRUSTED_PROXY_CIDRS. Zero is not a safe default for a hosted deployment because it disables client-IP rate limiting and Better Auth IP tracking.",
    });
  } else {
    const hops = Number(hopsRaw);
    if (!Number.isSafeInteger(hops) || hops < 0 || hops > MAX_TRUSTED_PROXY_HOPS) {
      problems.push({
        variable: "TRUSTED_PROXY_HOPS",
        message: `TRUSTED_PROXY_HOPS must be an integer from 0 to ${MAX_TRUSTED_PROXY_HOPS}.`,
      });
    } else if (hops > 0) {
      const cidrs = env.TRUSTED_PROXY_CIDRS?.trim();
      if (!cidrs) {
        problems.push({
          variable: "TRUSTED_PROXY_CIDRS",
          message:
            "TRUSTED_PROXY_CIDRS is required when TRUSTED_PROXY_HOPS is greater than 0. Comma-separate the ranges of every proxy that appends to X-Forwarded-For. For Render's default *.onrender.com URL that is Cloudflare's published ranges (https://www.cloudflare.com/ips-v4 and https://www.cloudflare.com/ips-v6) plus the private ranges its internal hop uses (10.0.0.0/8, 172.16.0.0/12, 192.168.0.0/16, fc00::/7). Render does not publish inbound proxy ranges, so the private ranges stand in for its internal hop; an internet attacker cannot originate from them. Never use 0.0.0.0/0 or ::/0.",
        });
      } else {
        try {
          parseTrustedProxyCidrs(cidrs);
        } catch (error) {
          problems.push({
            variable: "TRUSTED_PROXY_CIDRS",
            message:
              error instanceof Error
                ? error.message
                : "TRUSTED_PROXY_CIDRS must contain only valid IPv4/IPv6 addresses or CIDR ranges.",
          });
        }
      }
    } else if (env.TRUSTED_PROXY_CIDRS?.trim()) {
      problems.push({
        variable: "TRUSTED_PROXY_CIDRS",
        message:
          "TRUSTED_PROXY_CIDRS must be empty when TRUSTED_PROXY_HOPS is 0. Leave it blank, or raise the hop count to the number of proxies in front of the app.",
      });
    }
  }

  // Production always enforces email verification, so mail delivery is part of
  // the startup contract. Never silently disable verification instead.
  const smtpHost = env.SMTP_HOST?.trim();
  const smtpPort = Number(env.SMTP_PORT?.trim());
  const smtpUser = env.SMTP_USER?.trim();
  const smtpPassword = env.SMTP_PASSWORD || env.SMTP_PASS;
  const smtpFrom = env.SMTP_FROM?.trim() || env.SMTP_FROM_EMAIL?.trim();

  if (!smtpHost) {
    problems.push({
      variable: "SMTP_HOST",
      message:
        "SMTP_HOST is required in production for email verification. Set your provider's live relay host; a sandbox host such as sandbox.smtp.mailtrap.io cannot reach real mailboxes.",
    });
  }
  if (!Number.isInteger(smtpPort) || smtpPort < 1 || smtpPort > 65535) {
    problems.push({
      variable: "SMTP_PORT",
      message:
        "SMTP_PORT must be a valid TCP port in production. Use 465 for implicit TLS or 587/2525 for STARTTLS; every other port forces STARTTLS and delivery will fail.",
    });
  }
  if (!smtpUser) {
    problems.push({
      variable: "SMTP_USER",
      message:
        "SMTP_USER is required in production for email verification. Set the SMTP username from your provider's credentials page.",
    });
  }
  if (!smtpPassword) {
    problems.push({
      variable: "SMTP_PASSWORD",
      message:
        "SMTP_PASSWORD is required in production for email verification. Set the SMTP password from your provider's credentials page; SMTP_PASS is accepted as an alias.",
    });
  }
  if (!smtpFrom) {
    problems.push({
      variable: "SMTP_FROM",
      message:
        'SMTP_FROM is required in production for email verification. Set a sender address your provider has verified. A bare address is paired with SMTP_FROM_NAME; a full "Name <address>" value is used unchanged.',
    });
  }

  return problems;
}

/**
 * Fails closed at server startup when production URLs or the auth secret are
 * missing or unusable. There is deliberately no localhost fallback.
 */
export function assertProductionConfiguration(
  env: ConfigurationEnv = process.env,
): void {
  const problems = collectProductionConfigProblems(env);

  if (problems.length > 0) {
    throw new Error(
      [
        "Production configuration is invalid. The server will not start:",
        ...problems.map((problem) => `- ${problem.message}`),
        "Localhost fallbacks are disabled in production. See .env.example.",
      ].join("\n"),
    );
  }
}