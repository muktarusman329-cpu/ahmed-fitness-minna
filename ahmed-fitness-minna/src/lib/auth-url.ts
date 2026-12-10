export function getAuthBaseURL(): string {
  const configuredAuthURL = process.env.BETTER_AUTH_URL?.trim();
  if (configuredAuthURL) return configuredAuthURL;

  if (process.env.NODE_ENV !== "production") {
    return "http://127.0.0.1:3000";
  }

  throw new Error(
    "BETTER_AUTH_URL is required in production and must be the canonical HTTPS origin. Localhost fallbacks are disabled.",
  );
}
