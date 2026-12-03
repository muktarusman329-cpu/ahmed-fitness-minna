import { afterEach, describe, expect, it, vi } from "vitest";
import { getAuthBaseURL } from "@/lib/auth-url";

const originalEnv = {
  authURL: process.env.BETTER_AUTH_URL,
  siteURL: process.env.NEXT_PUBLIC_SITE_URL,
};

afterEach(() => {
  vi.unstubAllEnvs();

  if (originalEnv.authURL === undefined) delete process.env.BETTER_AUTH_URL;
  else process.env.BETTER_AUTH_URL = originalEnv.authURL;

  if (originalEnv.siteURL === undefined) delete process.env.NEXT_PUBLIC_SITE_URL;
  else process.env.NEXT_PUBLIC_SITE_URL = originalEnv.siteURL;

});

describe("Better Auth base URL", () => {
  it("uses the current fixed localhost origin when the non-production URL is blank", () => {
    process.env.BETTER_AUTH_URL = "  ";
    process.env.NEXT_PUBLIC_SITE_URL = "https://localhost:3000";

    expect(getAuthBaseURL()).toBe("http://127.0.0.1:3000");
  });

  it("uses an explicitly configured Better Auth URL", () => {
    process.env.BETTER_AUTH_URL = " https://gym.example.com ";

    expect(getAuthBaseURL()).toBe("https://gym.example.com");
  });

  it("fails clearly when production auth URL is missing", () => {
    vi.stubEnv("NODE_ENV", "production");
    process.env.BETTER_AUTH_URL = "";
    process.env.NEXT_PUBLIC_SITE_URL = "https://gym.example.com";

    expect(() => getAuthBaseURL()).toThrow(/BETTER_AUTH_URL is required in production/);
  });
});
