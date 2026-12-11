import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  handler: vi.fn(),
  getLoginRetryAfterSeconds: vi.fn(),
  recordLoginFailure: vi.fn(),
  recordLoginSuccess: vi.fn(),
  checkSharedRateLimit: vi.fn(),
  recordSecurityAudit: vi.fn(),
  getSession: vi.fn(),
  resolveTwoFactorChallengeUserId: vi.fn(),
  getRoleAssignment: vi.fn(),
  hasPasswordCredential: vi.fn(),
  isAuthEmailConfigured: vi.fn(),
  canUseEmailOtp: vi.fn(),
}));

vi.mock("better-auth/next-js", () => ({
  toNextJsHandler: () => ({ GET: mocks.handler, POST: mocks.handler }),
}));
vi.mock("@/lib/auth", () => ({
  getAuth: () => ({ api: { getSession: mocks.getSession } }),
}));
vi.mock("@/lib/auth-email", () => ({
  isAuthEmailConfigured: mocks.isAuthEmailConfigured,
}));
vi.mock("@/server/identity", () => ({
  getRoleAssignment: mocks.getRoleAssignment,
  hasPasswordCredential: mocks.hasPasswordCredential,
}));
vi.mock("@/server/two-factor-policy", () => ({
  canUseEmailOtp: mocks.canUseEmailOtp,
  resolveTwoFactorChallengeUserId: mocks.resolveTwoFactorChallengeUserId,
}));
vi.mock("@/server/login-throttle", () => ({
  normalizeLoginIdentifier: (identifier: string) => identifier.trim().toLowerCase(),
  getLoginRetryAfterSeconds: mocks.getLoginRetryAfterSeconds,
  recordLoginFailure: mocks.recordLoginFailure,
  recordLoginSuccess: mocks.recordLoginSuccess,
}));
vi.mock("@/server/security-audit", () => ({
  createRequestId: () => "request-id",
  hashAuditIdentifier: (identifier: string) => `hash:${identifier.trim().toLowerCase()}`,
  recordSecurityAudit: mocks.recordSecurityAudit,
}));
vi.mock("@/server/shared-rate-limit", () => ({
  checkSharedRateLimit: mocks.checkSharedRateLimit,
}));

import { GET, POST } from "./route";

function authRequest(path: string, body: Record<string, unknown> = {}): Request {
  return new Request(`https://gym.example.test/api/auth/${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.9" },
    body: JSON.stringify(body),
  });
}

function auditActions() {
  return mocks.recordSecurityAudit.mock.calls.map(([input]) => (input as { action: string }).action);
}

function consumedScopes() {
  return mocks.checkSharedRateLimit.mock.calls.map(([scope]) => scope);
}

function pendingChallenge(userId: string, role: string) {
  mocks.resolveTwoFactorChallengeUserId.mockResolvedValue(userId);
  mocks.getRoleAssignment.mockResolvedValue({ role });
}

function blockScope(scope: string, retryAfterSeconds: number) {
  mocks.checkSharedRateLimit.mockImplementation(async (requested: string) =>
    requested === scope
      ? { allowed: false, retryAfterSeconds }
      : { allowed: true, retryAfterSeconds: 0 },
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("TRUSTED_PROXY_HOPS", "1");
  vi.stubEnv("TRUSTED_PROXY_CIDRS", "198.51.100.0/24");
  mocks.handler.mockResolvedValue(Response.json({ user: { id: "user-1" } }, { status: 200 }));
  mocks.getLoginRetryAfterSeconds.mockResolvedValue(0);
  mocks.recordLoginFailure.mockResolvedValue(0);
  mocks.recordLoginSuccess.mockResolvedValue(undefined);
  mocks.checkSharedRateLimit.mockResolvedValue({ allowed: true, retryAfterSeconds: 0 });
  mocks.recordSecurityAudit.mockResolvedValue(undefined);
  mocks.getSession.mockResolvedValue(null);
  mocks.resolveTwoFactorChallengeUserId.mockResolvedValue(null);
  mocks.getRoleAssignment.mockResolvedValue(null);
  mocks.hasPasswordCredential.mockResolvedValue(true);
  mocks.isAuthEmailConfigured.mockReturnValue(true);
  mocks.canUseEmailOtp.mockImplementation(
    (role: string | null) => role !== "Owner" && role !== "Administrator",
  );
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("auth route: emailed sign-in codes", () => {
  it("refuses a code while email delivery is unavailable", async () => {
    mocks.isAuthEmailConfigured.mockReturnValue(false);

    const response = await POST(authRequest("two-factor/send-otp"));

    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ code: "OTP_NOT_CONFIGURED" });
    expect(mocks.handler).not.toHaveBeenCalled();
  });

  it("refuses a code for an account that must use an authenticator", async () => {
    pendingChallenge("owner-1", "Owner");

    const response = await POST(authRequest("two-factor/send-otp"));

    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({ code: "MFA_METHOD_NOT_ALLOWED" });
    expect(mocks.handler).not.toHaveBeenCalled();
    expect(consumedScopes()).toEqual([]);
  });

  it("holds a resend back with a cooldown before the delivery budget is spent", async () => {
    pendingChallenge("member-1", "Member");
    blockScope("auth-otp-send-cooldown", 27);

    const response = await POST(authRequest("two-factor/send-otp"));

    expect(response.status).toBe(429);
    expect(response.headers.get("retry-after")).toBe("27");
    expect(await response.json()).toMatchObject({ code: "RATE_LIMITED", retryAfterSeconds: 27 });
    expect(consumedScopes()).toEqual(["auth-otp-send-ip", "auth-otp-send-cooldown"]);
    expect(mocks.handler).not.toHaveBeenCalled();
  });

  it("caps how many codes a single challenge may deliver", async () => {
    pendingChallenge("member-1", "Member");
    blockScope("auth-otp-send-budget", 600);

    const response = await POST(authRequest("two-factor/send-otp"));

    expect(response.status).toBe(429);
    expect(consumedScopes()).toEqual([
      "auth-otp-send-ip",
      "auth-otp-send-cooldown",
      "auth-otp-send-budget",
    ]);
    expect(mocks.handler).not.toHaveBeenCalled();
  });

  it("delegates an allowed send and audits it without the code", async () => {
    pendingChallenge("member-1", "Member");

    const response = await POST(authRequest("two-factor/send-otp"));

    expect(response.status).toBe(200);
    expect(mocks.handler).toHaveBeenCalledTimes(1);
    expect(auditActions()).toContain("auth.otp.sent");
    expect(JSON.stringify(mocks.recordSecurityAudit.mock.calls)).not.toContain("491207");
  });

  it("stops a brute-force runner by account as well as by address", async () => {
    pendingChallenge("member-1", "Member");
    blockScope("auth-otp-verify-account", 480);

    const response = await POST(authRequest("two-factor/verify-otp", { code: "123456" }));

    expect(response.status).toBe(429);
    expect(consumedScopes()).toEqual(["auth-otp-verify-ip", "auth-otp-verify-account"]);
    expect(mocks.handler).not.toHaveBeenCalled();
  });

  it("never accepts an emailed code on behalf of staff at the verify step", async () => {
    pendingChallenge("admin-1", "Administrator");

    const response = await POST(authRequest("two-factor/verify-otp", { code: "123456" }));

    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({ code: "MFA_METHOD_NOT_ALLOWED" });
    expect(mocks.handler).not.toHaveBeenCalled();
  });

  it("keeps a submitted code out of the audit trail", async () => {
    pendingChallenge("member-1", "Member");
    mocks.handler.mockResolvedValue(
      Response.json({ code: "INVALID_CODE", message: "Invalid code" }, { status: 401 }),
    );

    const response = await POST(authRequest("two-factor/verify-otp", { code: "908123" }));

    expect(response.status).toBe(401);
    expect(JSON.stringify(mocks.recordSecurityAudit.mock.calls)).not.toContain("908123");
    expect(auditActions()).toContain("auth.otp.failed");
  });

  it("refuses to enrol email codes for a privileged account", async () => {
    mocks.getSession.mockResolvedValue({ user: { id: "owner-1" } });
    mocks.getRoleAssignment.mockResolvedValue({ role: "Owner" });

    const response = await POST(
      authRequest("two-factor/enable", { password: "long-enough-password", method: "otp" }),
    );

    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({ code: "MFA_METHOD_NOT_ALLOWED" });
    expect(mocks.handler).not.toHaveBeenCalled();
  });

  it("still enrols an authenticator app for a privileged account", async () => {
    mocks.getSession.mockResolvedValue({ user: { id: "owner-1" } });

    const response = await POST(
      authRequest("two-factor/enable", { password: "long-enough-password", method: "totp" }),
    );

    expect(response.status).toBe(200);
    expect(mocks.handler).toHaveBeenCalledTimes(1);
  });
});

describe("auth route: verification links", () => {
  function verifyRequest(query = "token=abc.def.ghi") {
    return new Request(`https://gym.example.test/api/auth/verify-email?${query}`, {
      headers: { "x-forwarded-for": "203.0.113.9" },
    });
  }

  it("answers a replayed link with the code the page understands", async () => {
    mocks.handler.mockResolvedValue(
      Response.json(
        { code: "TOKEN_ALREADY_USED", message: "This verification link has already been used." },
        { status: 401 },
      ),
    );

    const response = await GET(verifyRequest());

    expect(response.status).toBe(401);
    expect(await response.json()).toMatchObject({ code: "TOKEN_ALREADY_USED" });
    expect(auditActions()).toContain("auth.email-verification.link.reused");
  });

  it("limits how often one address can ask for a new link", async () => {
    blockScope("auth-verify-link-email", 900);

    const response = await POST(
      authRequest("send-verification-email", { email: "Member@Example.test" }),
    );

    expect(response.status).toBe(429);
    expect(await response.json()).toMatchObject({ retryAfterSeconds: 900 });
    expect(mocks.checkSharedRateLimit).toHaveBeenCalledWith(
      "auth-verify-link-email",
      "member@example.test",
      5,
      60 * 60 * 1000,
    );
    expect(mocks.handler).not.toHaveBeenCalled();
  });

  it("answers a resend the same way whether or not the account needs it", async () => {
    const first = await POST(
      authRequest("send-verification-email", { email: "member@example.test" }),
    );
    const second = await POST(
      authRequest("send-verification-email", { email: "ghost@example.test" }),
    );

    expect(first.status).toBe(second.status);
    expect(await second.json()).toEqual({ user: { id: "user-1" } });
  });

  it("limits the link itself by address and reads it as a GET", async () => {
    mocks.checkSharedRateLimit.mockImplementation(async () => ({
      allowed: false,
      retryAfterSeconds: 120,
    }));

    const response = await GET(verifyRequest());

    expect(response.status).toBe(429);
    expect(mocks.checkSharedRateLimit).toHaveBeenCalledWith(
      "auth-verify-link-get-ip",
      expect.any(String),
      30,
      10 * 60 * 1000,
    );
    expect(mocks.handler).not.toHaveBeenCalled();
  });
});
