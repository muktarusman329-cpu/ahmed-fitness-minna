import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ACCOUNT_SOURCE_HEADER,
  PROVISIONED_ACCOUNT_SOURCE,
} from "@/lib/account-source";

const state = vi.hoisted(() => ({
  emailConfigured: true,
  twoFactorOptions: undefined as
    | {
        issuer: string;
        otpOptions?: {
          period?: number;
          digits?: number;
          allowedAttempts?: number;
          storeOTP?: unknown;
          sendOTP?: (input: {
            user: { id: string; email: string; name: string; emailVerified?: boolean };
            otp: string;
          }) => Promise<void>;
        };
      }
    | undefined,
  options: undefined as
    | {
        plugins: Array<{ pluginId: string }>;
        emailAndPassword?: {
          requireEmailVerification?: boolean;
          sendResetPassword?: (input: {
            user: { email: string; name: string };
            url: string;
          }) => Promise<void>;
          onPasswordReset?: (input: { user: { id: string } }) => Promise<void>;
        };
        emailVerification?: {
          sendOnSignUp?: boolean;
          expiresIn?: number;
          autoSignInAfterVerification?: boolean;
          sendVerificationEmail?: (input: {
            user: { email: string; name: string };
            token: string;
          }) => Promise<void>;
        };
        rateLimit?: { customRules?: Record<string, { window: number; max: number }> };
        verification?: { storeIdentifier?: string };
        socialProviders?: Record<string, { clientId?: string; clientSecret?: string }>;
        account?: {
          encryptOAuthTokens?: boolean;
          accountLinking?: {
            enabled?: boolean;
            disableImplicitLinking?: boolean;
            trustedProviders?: string[];
            allowDifferentEmails?: boolean;
            allowUnlinkingAll?: boolean;
            updateUserInfoOnLink?: boolean;
          };
        };
        databaseHooks?: {
          user?: {
            create?: {
              after?: (
                user: { id: string; name: string; email: string },
                context: { headers?: unknown; path?: string } | null,
              ) => Promise<void>;
            };
            update?: {
              after?: (
                user: { id: string; name: string; email: string },
                context: { path?: string } | null,
              ) => Promise<void>;
            };
          };
          account?: {
            update?: {
              after?: (
                account: { userId: string; providerId: string },
                context: { path?: string } | null,
              ) => Promise<void>;
            };
          };
          session?: {
            create?: {
              before?: (
                session: { userId: string },
                context: { path?: string } | null,
              ) => Promise<boolean | void>;
            };
          };
        };
        hooks?: {
          before?: (context: {
            path?: string;
            body: Record<string, unknown>;
            query?: Record<string, unknown>;
          }) => Promise<unknown>;
          after?: (context: {
            path?: string;
            context: { responseHeaders?: Headers };
          }) => Promise<unknown>;
        };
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
  // Faithful to the real signature, which takes the status first and the message inside the body, so
  // a test can assert on what the API actually returns to the browser.
  APIError: class extends Error {
    constructor(
      status: string,
      body?: { message?: string },
    ) {
      super(body?.message ?? status);
      this.name = "APIError";
    }
  },
  createAuthMiddleware: (handler: unknown) => handler,
}));
vi.mock("better-auth/next-js", () => ({
  nextCookies: () => ({ pluginId: "nextCookies" }),
}));
vi.mock("better-auth/plugins", () => ({
  twoFactor: (options: NonNullable<typeof state.twoFactorOptions>) => {
    state.twoFactorOptions = options;
    return { pluginId: "twoFactor" };
  },
}));
vi.mock("@/lib/mongodb", () => ({
  getMongoClient: () => ({}),
  getMongoDb: () => ({}),
  getDb: async () => ({}),
}));
vi.mock("@/lib/auth-email", () => ({
  sendAuthEmail: vi.fn(),
  trySendAuthEmail: vi.fn(async () => true),
  isAuthEmailConfigured: () => state.emailConfigured,
}));
vi.mock("@/server/identity", () => ({
  assignRole: vi.fn(),
  getRoleAssignment: vi.fn(),
  getUserContact: vi.fn(),
}));
vi.mock("@/lib/auth-url", () => ({
  getAuthBaseURL: () => process.env.BETTER_AUTH_URL || "http://127.0.0.1:3000",
}));
vi.mock("@/server/staff-invitations", () => ({
  completeStaffInvitation: vi.fn(async () => null),
  getPendingStaffInvitation: vi.fn(async () => null),
  describeStaffRole: (role: string) => ({ roleLabel: role, workspaceLabel: `${role} workspace` }),
}));

afterEach(() => {
  vi.unstubAllEnvs();
});

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  state.options = undefined;
  state.twoFactorOptions = undefined;
  state.emailConfigured = true;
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
  // Production startup now requires this; the value is never dialed because the
  // database adapter is mocked in this suite.
  vi.stubEnv("MONGODB_URI", "mongodb://db.example.invalid:27017/ahmed-test");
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

  it("links the verification mail to the page that presents every outcome", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("AUTH_EMAIL_VERIFICATION_ENABLED", "true");
    vi.stubEnv("BETTER_AUTH_URL", "https://gym.example.test");

    const options = await configuredOptions();
    await options.emailVerification?.sendVerificationEmail?.({
      user: { email: "member@example.test", name: "Amina Yusuf" },
      token: "test token/with spaces",
    });

    const { sendAuthEmail } = await import("@/lib/auth-email");
    const expected = "https://gym.example.test/verify-email?token=test%20token%2Fwith%20spaces";
    expect(sendAuthEmail).toHaveBeenCalledWith({
      to: "member@example.test",
      subject: expect.stringMatching(/verify/i),
      text: expect.stringContaining(expected),
      html: expect.stringContaining(expected),
    });
  });

  it("keeps a verification link usable for a day", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("AUTH_EMAIL_VERIFICATION_ENABLED", "true");

    const options = await configuredOptions();

    expect(options.emailVerification?.expiresIn).toBe(24 * 60 * 60);
    expect(options.emailVerification?.autoSignInAfterVerification).toBe(false);
  });

  it("sends the branded reset link through the configured mailer", async () => {
    vi.stubEnv("NODE_ENV", "development");

    const options = await configuredOptions();
    const url = "https://gym.example.test/reset-password?token=test-token";
    await options.emailAndPassword?.sendResetPassword?.({
      user: { email: "member@example.test", name: "Amina Yusuf" },
      url,
    });

    const { sendAuthEmail } = await import("@/lib/auth-email");
    expect(sendAuthEmail).toHaveBeenCalledWith({
      to: "member@example.test",
      subject: expect.stringMatching(/reset your .* password/i),
      text: expect.stringContaining(url),
      html: expect.stringContaining(url),
    });
  });
});

describe("Better Auth MFA plugin configuration", () => {
  it("registers the TOTP plugin outside production even where enforcement is off", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("AUTH_MFA_ENFORCEMENT_ENABLED", "");

    const { plugins } = await configuredOptions();

    // Enrolment is a capability, not a mandate. When the plugin was left out, the
    // `/two-factor/enable` endpoint did not exist and the security screens
    // reported the 404 as a rejected password.
    expect(plugins).toContainEqual({ pluginId: "nextCookies" });
    expect(plugins).toContainEqual({ pluginId: "twoFactor" });
    // What the flag does govern: emailed codes stay unavailable until enforcement
    // is switched on, because a second factor nobody is asked for is not offered.
    expect(state.twoFactorOptions?.otpOptions).toBeUndefined();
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

describe("Better Auth email code delivery", () => {
  function enableMfa() {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("AUTH_MFA_ENFORCEMENT_ENABLED", "true");
  }

  async function sendCode(user: {
    id: string;
    email: string;
    name: string;
    emailVerified?: boolean;
  }) {
    await configuredOptions();
    const { getRoleAssignment } = await import("@/server/identity");
    vi.mocked(getRoleAssignment).mockResolvedValue({ role: userRoles.get(user.id) } as never);
    return state.twoFactorOptions?.otpOptions?.sendOTP?.({ user, otp: "491207" });
  }

  const userRoles = new Map<string, string>();

  it("offers no email codes while the mailer is unavailable", async () => {
    enableMfa();
    state.emailConfigured = false;

    await configuredOptions();

    expect(state.twoFactorOptions?.otpOptions).toBeUndefined();
  });

  it("offers no email codes while enforcement is off", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("AUTH_MFA_ENFORCEMENT_ENABLED", "");

    const { plugins } = await configuredOptions();

    expect(state.twoFactorOptions?.otpOptions).toBeUndefined();
    // A code nobody is asked for is not offered, but the enrolment capability the
    // old absent-plugin assertion depended on stays mounted.
    expect(plugins).toContainEqual({ pluginId: "twoFactor" });
  });

  it("times a code out after five minutes", async () => {
    enableMfa();

    await configuredOptions();

    expect(state.twoFactorOptions?.otpOptions?.period).toBe(5);
    expect(state.twoFactorOptions?.otpOptions?.digits).toBe(6);
    expect(state.twoFactorOptions?.otpOptions?.allowedAttempts).toBe(5);
  });

  it("stores a keyed digest instead of the code", async () => {
    enableMfa();

    await configuredOptions();
    const store = state.twoFactorOptions?.otpOptions?.storeOTP;

    expect(store).not.toBe("plain");
    expect(store).toHaveProperty("hash");
  });

  it("refuses to mail a code to an address the gym has not verified", async () => {
    enableMfa();

    await expect(
      sendCode({
        id: "member-1",
        email: "member@example.test",
        name: "Amina Yusuf",
        emailVerified: false,
      }),
    ).rejects.toThrow(/verified/i);

    const { sendAuthEmail } = await import("@/lib/auth-email");
    expect(sendAuthEmail).not.toHaveBeenCalled();
  });

  it("refuses to mail a code to a privileged staff account", async () => {
    enableMfa();
    userRoles.set("owner-1", "Owner");

    await expect(
      sendCode({
        id: "owner-1",
        email: "owner@example.test",
        name: "Owner",
        emailVerified: true,
      }),
    ).rejects.toThrow(/authenticator/i);

    const { sendAuthEmail } = await import("@/lib/auth-email");
    expect(sendAuthEmail).not.toHaveBeenCalled();
  });

  it("mails an ordinary account the code it just generated", async () => {
    enableMfa();
    userRoles.set("member-1", "Member");

    await sendCode({
      id: "member-1",
      email: "member@example.test",
      name: "Amina Yusuf",
      emailVerified: true,
    });

    const { sendAuthEmail } = await import("@/lib/auth-email");
    expect(sendAuthEmail).toHaveBeenCalledTimes(1);
    expect(sendAuthEmail).toHaveBeenCalledWith({
      to: "member@example.test",
      subject: expect.stringMatching(/code/i),
      text: expect.stringContaining("491207"),
      html: expect.stringContaining("491207"),
    });
  });

  it("tells the reader how long the code lasts and that it works once", async () => {
    enableMfa();
    userRoles.set("trainer-1", "Trainer");

    await sendCode({
      id: "trainer-1",
      email: "trainer@example.test",
      name: "Bilal Ahmed",
      emailVerified: true,
    });

    const { sendAuthEmail } = await import("@/lib/auth-email");
    const payload = vi.mocked(sendAuthEmail).mock.calls[0][0] as { text: string };
    expect(payload.text).toMatch(/5 minutes/i);
    expect(payload.text).toMatch(/once/i);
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

describe("Better Auth Google OAuth configuration", () => {
  it("does not register a social provider without both credentials", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("GOOGLE_CLIENT_ID", "client-id.apps.googleusercontent.com");
    vi.stubEnv("GOOGLE_CLIENT_SECRET", "");

    const { socialProviders } = await configuredOptions();

    expect(socialProviders).toBeUndefined();
  });

  it("registers Google with the configured credentials", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("GOOGLE_CLIENT_ID", "client-id.apps.googleusercontent.com");
    vi.stubEnv("GOOGLE_CLIENT_SECRET", "test-only-google-secret");

    const { socialProviders } = await configuredOptions();

    expect(socialProviders?.google).toEqual({
      clientId: "client-id.apps.googleusercontent.com",
      clientSecret: "test-only-google-secret",
    });
  });

  it("links accounts only through verified ownership and never rewrites profiles", async () => {
    vi.stubEnv("NODE_ENV", "development");

    const { account } = await configuredOptions();

    expect(account?.encryptOAuthTokens).toBe(true);
    expect(account?.accountLinking).toEqual({
      enabled: true,
      disableImplicitLinking: false,
      trustedProviders: [],
      allowDifferentEmails: false,
      allowUnlinkingAll: false,
      updateUserInfoOnLink: false,
    });
  });

  it("rate limits OAuth sign-in start attempts", async () => {
    vi.stubEnv("NODE_ENV", "development");

    const { rateLimit } = await configuredOptions();

    expect(rateLimit?.customRules?.["/sign-in/social"]).toEqual({ window: 60, max: 20 });
  });

  it("assigns Member to newly created OAuth users without touching existing roles", async () => {
    vi.stubEnv("NODE_ENV", "development");

    const options = await configuredOptions();
    await options.databaseHooks?.user?.create?.after?.(
      {
        id: "google-user-1",
        name: "Amina Yusuf",
        email: "amina@example.test",
      },
      null,
    );

    const { assignRole } = await import("@/server/identity");
    expect(assignRole).toHaveBeenCalledTimes(1);
    expect(assignRole).toHaveBeenCalledWith("google-user-1", "Member");

    // The user-update hook exists only to notify about two-factor changes, so it
    // must never re-assign or widen a role.
    const afterUserUpdate = options.databaseHooks?.user?.update?.after;
    expect(afterUserUpdate).toBeDefined();
    vi.mocked(assignRole).mockClear();
    await afterUserUpdate?.(
      { id: "google-user-1", name: "Amina Yusuf", email: "amina@example.test" },
      { path: "/update-user" },
    );
    expect(assignRole).not.toHaveBeenCalled();
  });

  it("refuses OAuth sessions for MFA-mandated roles", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("AUTH_MFA_ENFORCEMENT_ENABLED", "true");

    const options = await configuredOptions();
    const { getRoleAssignment } = await import("@/server/identity");
    const before = options.databaseHooks?.session?.create?.before;
    const callback = { path: "/callback/google" };

    vi.mocked(getRoleAssignment).mockResolvedValue({ role: "Owner" } as never);
    expect(await before?.({ userId: "owner-1" }, callback)).toBe(false);

    vi.mocked(getRoleAssignment).mockResolvedValue({ role: "Administrator" } as never);
    expect(await before?.({ userId: "admin-1" }, callback)).toBe(false);

    vi.mocked(getRoleAssignment).mockResolvedValue({ role: "Member" } as never);
    expect(await before?.({ userId: "member-1" }, callback)).toBeUndefined();
  });

  it("leaves email sessions and non-enforced environments alone", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("AUTH_MFA_ENFORCEMENT_ENABLED", "true");

    const enforced = await configuredOptions();
    const { getRoleAssignment } = await import("@/server/identity");
    vi.mocked(getRoleAssignment).mockResolvedValue({ role: "Owner" } as never);
    expect(
      await enforced.databaseHooks?.session?.create?.before?.(
        { userId: "owner-1" },
        { path: "/sign-in/email" },
      ),
    ).toBeUndefined();

    vi.resetModules();
    state.options = undefined;
    vi.stubEnv("AUTH_MFA_ENFORCEMENT_ENABLED", "");
    const relaxed = await configuredOptions();
    expect(
      await relaxed.databaseHooks?.session?.create?.before?.(
        { userId: "owner-1" },
        { path: "/callback/google" },
      ),
    ).toBeUndefined();
  });
});

describe("account email notifications from auth hooks", () => {
  const member = {
    id: "user-1",
    name: "Amina Yusuf",
    email: "amina@example.test",
  };

  async function sentNotifications() {
    const { trySendAuthEmail } = await import("@/lib/auth-email");
    return vi.mocked(trySendAuthEmail).mock.calls.map(([email]) => email);
  }

  it("welcomes a self-registered member with a branded sign-in link", async () => {
    vi.stubEnv("NODE_ENV", "development");

    const options = await configuredOptions();
    await options.databaseHooks?.user?.create?.after?.(member, { headers: undefined });

    const [welcome] = await sentNotifications();
    expect(welcome).toMatchObject({
      to: "amina@example.test",
      subject: expect.stringMatching(/welcome to lamar fitness/i),
    });
    expect(welcome?.html).toContain("Sign in to your account");
    expect(welcome?.text).toContain("/login");
  });

  it("does not duplicate the welcome mail for a provisioned invitation", async () => {
    vi.stubEnv("NODE_ENV", "development");

    const options = await configuredOptions();
    const { assignRole } = await import("@/server/identity");

    await options.databaseHooks?.user?.create?.after?.(member, {
      headers: new Headers({ [ACCOUNT_SOURCE_HEADER]: PROVISIONED_ACCOUNT_SOURCE }),
    });
    await options.databaseHooks?.user?.create?.after?.(member, {
      headers: { [ACCOUNT_SOURCE_HEADER]: PROVISIONED_ACCOUNT_SOURCE },
    });

    expect(assignRole).toHaveBeenCalledWith(member.id, "Member");
    expect(await sentNotifications()).toEqual([]);
  });

  it("reports two-factor changes with the security page for the right role", async () => {
    vi.stubEnv("NODE_ENV", "development");

    const options = await configuredOptions();
    const afterUpdate = options.databaseHooks?.user?.update?.after;
    const { getRoleAssignment } = await import("@/server/identity");

    vi.mocked(getRoleAssignment).mockResolvedValue({ role: "Member" } as never);
    await afterUpdate?.(member, { path: "/two-factor/enable" });
    const [enabled] = await sentNotifications();
    expect(enabled?.subject).toMatch(/enabled on your .* account/);
    expect(enabled?.html).toContain("/account/security");

    vi.mocked(getRoleAssignment).mockResolvedValue({ role: "Administrator" } as never);
    await afterUpdate?.(member, { path: "/two-factor/disable" });
    const [, disabled] = await sentNotifications();
    expect(disabled?.subject).toMatch(/disabled on your .* account/);
    expect(disabled?.html).toContain("/admin/security");
  });

  it("stays silent for unrelated user updates", async () => {
    vi.stubEnv("NODE_ENV", "development");

    const options = await configuredOptions();
    await options.databaseHooks?.user?.update?.after?.(member, { path: "/update-user" });

    expect(await sentNotifications()).toEqual([]);
  });

  it("confirms a password change to the address on the account", async () => {
    vi.stubEnv("NODE_ENV", "development");

    const options = await configuredOptions();
    const afterAccountUpdate = options.databaseHooks?.account?.update?.after;
    const { getUserContact } = await import("@/server/identity");
    vi.mocked(getUserContact).mockResolvedValue({
      name: "Amina Yusuf",
      email: "amina@example.test",
    });

    await afterAccountUpdate?.(
      { userId: member.id, providerId: "credential" },
      { path: "/change-password" },
    );

    const [notice] = await sentNotifications();
    expect(notice?.subject).toMatch(/password was changed/);
    expect(notice?.html).toContain("/forgot-password");
  });

  it("stays out of a token reset, where the adapter reports a bulk result", async () => {
    vi.stubEnv("NODE_ENV", "development");

    const options = await configuredOptions();
    const afterAccountUpdate = options.databaseHooks?.account?.update?.after;
    const { completeStaffInvitation } = await import("@/server/staff-invitations");

    // mongodbAdapter's updateMany hands the hook a write summary, not an account.
    await afterAccountUpdate?.({ acknowledged: true, modifiedCount: 1 } as never, {
      path: "/reset-password",
    });

    expect(completeStaffInvitation).not.toHaveBeenCalled();
    expect(await sentNotifications()).toEqual([]);
  });

  it("activates an invited account from the reset callback without a change notice", async () => {
    vi.stubEnv("NODE_ENV", "development");

    const options = await configuredOptions();
    const { completeStaffInvitation } = await import("@/server/staff-invitations");
    const { getUserContact } = await import("@/server/identity");
    vi.mocked(getUserContact).mockResolvedValue({
      name: "Aisha Bello",
      email: "aisha@example.test",
    });
    vi.mocked(completeStaffInvitation).mockResolvedValue({
      status: "accepted",
      role: "Reception",
      sentAt: new Date().toISOString(),
      expiresAt: new Date().toISOString(),
      acceptedAt: new Date().toISOString(),
      resendCount: 1,
      delivery: "sent",
    });

    await options.emailAndPassword?.onPasswordReset?.({ user: { id: member.id } });

    expect(completeStaffInvitation).toHaveBeenCalledWith(member.id);
    expect(await sentNotifications()).toEqual([]);
  });

  it("still tells a member when a forgotten-password reset changed their password", async () => {
    vi.stubEnv("NODE_ENV", "development");

    const options = await configuredOptions();
    const { getUserContact } = await import("@/server/identity");
    const { completeStaffInvitation } = await import("@/server/staff-invitations");
    vi.mocked(completeStaffInvitation).mockResolvedValue(null);
    vi.mocked(getUserContact).mockResolvedValue({
      name: "Amina Yusuf",
      email: "amina@example.test",
    });

    await options.emailAndPassword?.onPasswordReset?.({ user: { id: member.id } });

    const [notice] = await sentNotifications();
    expect(notice?.subject).toMatch(/password was changed/);
  });

  it("ignores non-credential writes and accounts with no usable address", async () => {
    vi.stubEnv("NODE_ENV", "development");

    const options = await configuredOptions();
    const afterAccountUpdate = options.databaseHooks?.account?.update?.after;
    const { getUserContact } = await import("@/server/identity");

    await afterAccountUpdate?.({ userId: member.id, providerId: "google" }, { path: "/change-password" });

    vi.mocked(getUserContact).mockResolvedValue(null);
    await afterAccountUpdate?.(
      { userId: member.id, providerId: "credential" },
      { path: "/change-password" },
    );

    expect(await sentNotifications()).toEqual([]);
  });
});

describe("sessions a server-side sign-up creates", () => {
  function signUpResponse(): Headers {
    const headers = new Headers();
    headers.append("set-cookie", "_better-auth.session_token=invited-token; Path=/; HttpOnly");
    return headers;
  }

  it("keeps an invited account's session off the response that invited it", async () => {
    const options = await configuredOptions();
    const after = options.hooks?.after;
    expect(after).toBeTypeOf("function");
    // Imported with the options, because `vi.resetModules()` gives every case a
    // fresh module graph and only the current scope is visible to the hook.
    const { runServerProvisionedSignUp } = await import("@/lib/provisioning-scope");

    // A person signing themselves up is the account's first holder, so their
    // cookies stay exactly where the endpoint put them.
    const selfSignUp = signUpResponse();
    await after?.({ path: "/sign-up/email", context: { responseHeaders: selfSignUp } });
    expect(selfSignUp.get("set-cookie")).toContain("invited-token");

    // Provisioning runs in its own scope, and the answer belongs to the Owner.
    const provisioned = signUpResponse();
    await runServerProvisionedSignUp(async () =>
      after?.({ path: "/sign-up/email", context: { responseHeaders: provisioned } }),
    );
    expect(provisioned.get("set-cookie")).toBeNull();

    // The tag covers sign-up alone: no other response is second-hand.
    const signIn = signUpResponse();
    await runServerProvisionedSignUp(async () =>
      after?.({ path: "/sign-in/email", context: { responseHeaders: signIn } }),
    );
    expect(signIn.get("set-cookie")).toContain("invited-token");
  });
});

describe("the account type a price is decided from", () => {
  async function runBefore(context: { path: string; body: Record<string, unknown> }) {
    const options = await configuredOptions();
    const before = options.hooks?.before;
    expect(before).toBeTypeOf("function");
    await before?.(context);
  }

  it("refuses a self-service rewrite after the account exists", async () => {
    // `input: true` is what lets the sign-up form carry `student`, and Better Auth offers every input
    // field on `/update-user` too. Without this refusal a member could convert their ten percent
    // joining rate into the twenty percent student rate at will.
    await expect(
      runBefore({ path: "/update-user", body: { name: "Ada Okafor", student: true } }),
    ).rejects.toThrow(/cannot be changed after registration/);
  });

  it("refuses the downgrade too, so the rule is about the field rather than the direction", async () => {
    await expect(
      runBefore({ path: "/update-user", body: { student: false } }),
    ).rejects.toThrow(/cannot be changed after registration/);
  });

  it("still accepts the declaration on the path that decides it", async () => {
    await expect(
      runBefore({
        path: "/sign-up/email",
        body: {
          name: "Ada Okafor",
          email: "ada@example.com",
          password: "Long-secure-Password1!",
          student: true,
        },
      }),
    ).resolves.toBeUndefined();
  });

  it("leaves a profile update that says nothing about the account type alone", async () => {
    await expect(
      runBefore({ path: "/update-user", body: { name: "Ada Okafor" } }),
    ).resolves.toBeUndefined();
  });
});
