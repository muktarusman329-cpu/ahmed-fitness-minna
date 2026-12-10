import { beforeEach, describe, expect, it, vi } from "vitest";

class Redirect extends Error {
  constructor(public readonly to: string) {
    super(`redirect:${to}`);
  }
}

const state = vi.hoisted(() => ({
  session: null as
    | { user: { id: string; name: string; email: string; emailVerified?: boolean; twoFactorEnabled?: boolean } }
    | null,
  assignment: null as { role: string; permissions: string[]; suspendedAt: Date | null } | null,
  enrolledMethod: null as "totp" | "otp" | null,
}));

vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Redirect(to);
  },
}));
vi.mock("@/lib/auth", () => ({
  getAuth: () => ({ api: { getSession: async () => state.session } }),
  getAuthBaseURL: () => "https://gym.example.test",
}));
vi.mock("@/server/identity", async () => {
  const actual = await vi.importActual<{
    AUTH_ROLES: string[];
    AUTH_PERMISSIONS: string[];
  }>("@/server/identity");
  return {
    AUTH_ROLES: actual.AUTH_ROLES,
    AUTH_PERMISSIONS: actual.AUTH_PERMISSIONS,
    getRoleAssignment: async () => state.assignment,
    isTrainerAssignedToMember: async () => false,
  };
});
vi.mock("@/server/profile-picture", () => ({ resolveAccountImage: async () => null }));
vi.mock("@/server/two-factor-policy", () => ({
  resolveSecondFactorMethod: async () => state.enrolledMethod,
  canUseEmailOtp: () => true,
}));

/**
 * `requirePageActor` reads through React's `cache`, which stays warm for the
 * life of a module instance. Each test therefore needs a freshly evaluated copy
 * of the module or the first result would answer every later question.
 */
async function loadAuthz() {
  vi.resetModules();
  return import("@/server/authz");
}

function signedIn(overrides: Record<string, unknown> = {}) {
  state.session = {
    user: {
      id: "user-1",
      name: "Amina Yusuf",
      email: "member@example.test",
      emailVerified: true,
      twoFactorEnabled: false,
      ...overrides,
    },
  };
  state.assignment = { role: "Member", permissions: [], suspendedAt: null };
}

async function captureRedirect(run: () => Promise<unknown>): Promise<string | null> {
  try {
    await run();
    return null;
  } catch (error) {
    if (error instanceof Redirect) return error.to;
    throw error;
  }
}

beforeEach(() => {
  state.session = null;
  state.assignment = null;
  state.enrolledMethod = null;
  vi.stubEnv("NODE_ENV", "development");
});

describe("protected pages and unverified addresses", () => {
  it("sends a signed-in member with an unverified address to the verification page", async () => {
    vi.stubEnv("AUTH_EMAIL_VERIFICATION_ENABLED", "true");
    signedIn({ emailVerified: false });
    const { requirePageActor } = await loadAuthz();

    expect(await captureRedirect(requirePageActor)).toBe("/verify-email");
  });

  it("lets the same account through when verification is not required", async () => {
    vi.stubEnv("AUTH_EMAIL_VERIFICATION_ENABLED", "");
    signedIn({ emailVerified: false });
    const { requirePageActor } = await loadAuthz();

    const actor = await requirePageActor();

    expect(actor.emailVerified).toBe(false);
  });

  it("keeps an unauthenticated visitor at the sign-in page", async () => {
    vi.stubEnv("AUTH_EMAIL_VERIFICATION_ENABLED", "true");
    const { requirePageActor } = await loadAuthz();

    expect(await captureRedirect(requirePageActor)).toBe("/login");
  });

  it("applies the verification gate to role pages too", async () => {
    vi.stubEnv("AUTH_EMAIL_VERIFICATION_ENABLED", "true");
    signedIn({ emailVerified: false });
    const { requirePageRole } = await loadAuthz();

    expect(await captureRedirect(() => requirePageRole("Member"))).toBe("/verify-email");
  });

  it("redirects a verified member whose role does not match the page", async () => {
    vi.stubEnv("AUTH_EMAIL_VERIFICATION_ENABLED", "true");
    signedIn();
    const { requirePageRole } = await loadAuthz();

    expect(await captureRedirect(() => requirePageRole("Trainer"))).toBe("/dashboard");
  });

  it("bounces a staff account that only holds email codes to the authenticator setup page", async () => {
    vi.stubEnv("AUTH_EMAIL_VERIFICATION_ENABLED", "true");
    vi.stubEnv("AUTH_MFA_ENFORCEMENT_ENABLED", "true");
    signedIn({ twoFactorEnabled: true });
    state.assignment = { role: "Administrator", permissions: [], suspendedAt: null };
    state.enrolledMethod = "otp";
    const { requirePageRole } = await loadAuthz();

    expect(await captureRedirect(() => requirePageRole("Administrator"))).toBe("/admin/security");
  });

  it("keeps a staff account with a real authenticator in the workspace", async () => {
    vi.stubEnv("AUTH_EMAIL_VERIFICATION_ENABLED", "true");
    vi.stubEnv("AUTH_MFA_ENFORCEMENT_ENABLED", "true");
    signedIn({ twoFactorEnabled: true });
    state.assignment = { role: "Administrator", permissions: [], suspendedAt: null };
    state.enrolledMethod = "totp";
    const { requirePageRole } = await loadAuthz();

    const actor = await requirePageRole("Administrator");

    expect(actor.twoFactorMethod).toBe("totp");
  });
});
