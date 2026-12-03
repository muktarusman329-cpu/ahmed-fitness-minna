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

describe("Better Auth email verification configuration", () => {
  it("does not require verification outside production unless enabled", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("AUTH_EMAIL_VERIFICATION_ENABLED", "");

    const options = await configuredOptions();

    expect(options.emailAndPassword?.requireEmailVerification).toBe(false);
    expect(options.emailVerification?.sendOnSignUp).toBe(false);
  });

  it("requires verification in production even when the flag is disabled", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("AUTH_EMAIL_VERIFICATION_ENABLED", "false");
    vi.stubEnv("BETTER_AUTH_SECRET", "test-only-secret-with-at-least-thirty-two-characters");
    vi.stubEnv("BETTER_AUTH_URL", "https://build.example.invalid");
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://build.example.invalid");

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
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("AUTH_MFA_ENFORCEMENT_ENABLED", "false");
    vi.stubEnv("BETTER_AUTH_SECRET", "test-only-secret-with-at-least-thirty-two-characters");
    vi.stubEnv("BETTER_AUTH_URL", "https://build.example.invalid");
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://build.example.invalid");

    const { plugins } = await configuredOptions();

    expect(plugins).toContainEqual({ pluginId: "twoFactor" });
  });
});
