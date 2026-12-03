import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  plugins: [] as Array<{ pluginId: string }>,
}));

vi.mock("@better-auth/mongo-adapter", () => ({
  mongodbAdapter: () => ({}),
}));
vi.mock("better-auth", () => ({
  betterAuth: (options: { plugins: Array<{ pluginId: string }> }) => {
    state.plugins = options.plugins;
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
  state.plugins = [];
});

async function configuredPlugins() {
  const { getAuth } = await import("@/lib/auth");
  getAuth();
  return state.plugins;
}

describe("Better Auth MFA plugin configuration", () => {
  it("omits the TOTP plugin by default outside production", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("AUTH_MFA_ENFORCEMENT_ENABLED", "");

    const plugins = await configuredPlugins();

    expect(plugins).toContainEqual({ pluginId: "nextCookies" });
    expect(plugins).not.toContainEqual({ pluginId: "twoFactor" });
  });

  it("registers the TOTP plugin when development enforcement is enabled", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("AUTH_MFA_ENFORCEMENT_ENABLED", "true");

    const plugins = await configuredPlugins();

    expect(plugins).toContainEqual({ pluginId: "twoFactor" });
  });

  it("always registers the TOTP plugin in production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("AUTH_MFA_ENFORCEMENT_ENABLED", "false");
    vi.stubEnv("BETTER_AUTH_SECRET", "test-only-secret-with-at-least-thirty-two-characters");
    vi.stubEnv("BETTER_AUTH_URL", "https://build.example.invalid");

    const plugins = await configuredPlugins();

    expect(plugins).toContainEqual({ pluginId: "twoFactor" });
  });
});
