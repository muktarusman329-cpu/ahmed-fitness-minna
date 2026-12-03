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
