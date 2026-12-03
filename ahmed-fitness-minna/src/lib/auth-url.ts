export function getAuthBaseURL(): string {
  const configuredAuthURL = process.env.BETTER_AUTH_URL?.trim();
  if (configuredAuthURL) return configuredAuthURL;

  if (process.env.NODE_ENV !== "production") {
    return "http://127.0.0.1:3000";
  }

  return process.env.NEXT_PUBLIC_SITE_URL?.trim() || "http://localhost:3000";
}
