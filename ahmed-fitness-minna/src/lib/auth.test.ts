import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  options: undefined as
    | {
        plugins: Array<{ pluginId: string }>;
        emailAndPassword?: { requireEmailVerification?: boolean };
        emailVerification?: {
          sendOnSignUp?: boolean;
          sendVerificationEmail?: (input: {
            user: { email: string };
            url: string;
          }) => Promise<void>;
        };
        rateLimit?: { customRules?: Record<string, { window: number; max: number }> };
        verification?: { storeIdentifier?: string };
        advanced?: {
          ipAddress?:
            | { trustedProxies?: string[]; ipAddressHeaders?: string[] }
            | { disableIpTracking?: boolean };
        };
      }
    | undefined,
}));

vi.mock("@better-auth/mongo-adapter", () => ({
  mongodbAdapter: () => ({}),
}));
vi.mock("better-auth", () => ({
  betterAuth: (options: NonNullable<typeof state.options>) => {
    state.options = options;
    return {};
  },
}));
vi.mock("better-auth/api", () => ({
  APIError: class extends Error {},
  createAuthMiddleware: (handler: unknown) => handler,
}));
vi.mock("better-auth/next-js", () => ({
  nextCookies: () => ({ pluginId: "nextCookies" }),
}));
vi.mock("better-auth/plugins", () => ({
  twoFactor: () => ({ pluginId: "twoFactor" }),
}));
vi.mock("@/lib/mongodb", () => ({
  getMongoClient: () => ({}),
  getMongoDb: () => ({}),
}));
vi.mock("@/lib/auth-email", () => ({
  sendAuthEmail: vi.fn(),
}));
vi.mock("@/server/identity", () => ({
  assignRole: vi.fn(),
}));
vi.mock("@/lib/auth-url", () => ({
  getAuthBaseURL: () => process.env.BETTER_AUTH_URL || "http://127.0.0.1:3000",
}));

afterEach(() => {
  vi.unstubAllEnvs();
});

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  state.options = undefined;
});

async function configuredOptions() {
  const { getAuth } = await import("@/lib/auth");
  getAuth();
  if (!state.options) throw new Error("Better Auth options were not captured.");
  return state.options;
}

function stubProductionEnvironment() {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("BETTER_AUTH_SECRET", "test-only-secret-with-at-least-thirty-two-characters");
  vi.stubEnv("BETTER_AUTH_URL", "https://build.example.invalid");
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://build.example.invalid");
  vi.stubEnv("TRUSTED_PROXY_HOPS", "0");
  vi.stubEnv("TRUSTED_PROXY_CIDRS", "");
  vi.stubEnv("SMTP_HOST", "smtp.example.invalid");
  vi.stubEnv("SMTP_PORT", "587");
  vi.stubEnv("SMTP_USER", "mailer");
  vi.stubEnv("SMTP_PASSWORD", "test-only-smtp-password");
  vi.stubEnv("SMTP_FROM", "gym@example.invalid");
}

describe("Better Auth email verification configuration", () => {
  it("does not require verification outside production unless enabled", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("AUTH_EMAIL_VERIFICATION_ENABLED", "");

    const options = await configuredOptions();

    expect(options.emailAndPassword?.requireEmailVerification).toBe(false);
    expect(options.emailVerification?.sendOnSignUp).toBe(false);
  });

  it("requires verification in production even when the flag is disabled", async () => {
    stubProductionEnvironment();
    vi.stubEnv("AUTH_EMAIL_VERIFICATION_ENABLED", "false");

    const options = await configuredOptions();

    expect(options.emailAndPassword?.requireEmailVerification).toBe(true);
    expect(options.emailVerification?.sendOnSignUp).toBe(true);
  });

  it("sends the verification link through the configured mailer", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("AUTH_EMAIL_VERIFICATION_ENABLED", "true");

    const options = await configuredOptions();
    const url = "https://gym.example.test/api/auth/verify-email?token=test-token";
    await options.emailVerification?.sendVerificationEmail?.({
      user: { email: "member@example.test" },
      url,
    });

    const { sendAuthEmail } = await import("@/lib/auth-email");
    expect(sendAuthEmail).toHaveBeenCalledWith({
      to: "member@example.test",
      subject: expect.stringMatching(/verify/i),
      text: expect.stringContaining(url),
    });
  });
});

describe("Better Auth MFA plugin configuration", () => {
  it("omits the TOTP plugin by default outside production", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("AUTH_MFA_ENFORCEMENT_ENABLED", "");

    const { plugins } = await configuredOptions();

    expect(plugins).toContainEqual({ pluginId: "nextCookies" });
    expect(plugins).not.toContainEqual({ pluginId: "twoFactor" });
  });

  it("registers the TOTP plugin when development enforcement is enabled", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("AUTH_MFA_ENFORCEMENT_ENABLED", "true");

    const { plugins } = await configuredOptions();

    expect(plugins).toContainEqual({ pluginId: "twoFactor" });
  });

  it("always registers the TOTP plugin in production", async () => {
    stubProductionEnvironment();
    vi.stubEnv("AUTH_MFA_ENFORCEMENT_ENABLED", "false");

    const { plugins } = await configuredOptions();

    expect(plugins).toContainEqual({ pluginId: "twoFactor" });
  });
});

describe("Better Auth client IP configuration", () => {
  it("disables IP tracking when no trusted proxy is declared", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("TRUSTED_PROXY_CIDRS", "");

    const { advanced } = await configuredOptions();

    expect(advanced?.ipAddress).toEqual({ disableIpTracking: true });
  });

  it("trusts only explicitly configured proxies", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("TRUSTED_PROXY_CIDRS", "10.0.0.0/8, 2001:db8::/32");
    vi.stubEnv("AUTH_IP_ADDRESS_HEADERS", "x-forwarded-for");

    const { advanced } = await configuredOptions();

    expect(advanced?.ipAddress).toEqual({
      trustedProxies: ["10.0.0.0/8", "2001:db8::/32"],
      ipAddressHeaders: ["x-forwarded-for"],
    });
  });

  it("keeps library rate limiting in place as a coarse backstop", async () => {
    vi.stubEnv("NODE_ENV", "development");

    const { rateLimit } = await configuredOptions();

    expect(rateLimit?.customRules?.["/sign-in/email"]).toEqual({ window: 60, max: 30 });
    expect(rateLimit?.customRules?.["/sign-up/email"]).toEqual({ window: 60, max: 30 });
  });

  it("stores reset and verification identifiers hashed at rest", async () => {
    vi.stubEnv("NODE_ENV", "development");

    const { verification } = await configuredOptions();

    expect(verification?.storeIdentifier).toBe("hashed");
  });
});
