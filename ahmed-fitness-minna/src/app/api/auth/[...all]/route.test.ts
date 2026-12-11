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
  hasPasswordCredential: vi.fn(async () => true),
  isAuthEmailConfigured: vi.fn(),
  canUseEmailOtp: vi.fn((role: string | null) =>
    role !== "Owner" && role !== "Administrator",
  ),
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

function authRequest(
  path: string,
  body: Record<string, unknown>,
  headers: Record<string, string> = {},
): Request {
  return new Request(`https://gym.example.test/api/auth/${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
}

function forwardedRequest(
  path: string,
  body: Record<string, unknown>,
  forwardedFor: string,
): Request {
  return authRequest(path, body, { "x-forwarded-for": forwardedFor });
}

async function auditCalls() {
  return mocks.recordSecurityAudit.mock.calls.map(([input]) => input as Record<string, unknown>);
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("TRUSTED_PROXY_HOPS", "");
  vi.stubEnv("TRUSTED_PROXY_CIDRS", "");
  mocks.handler.mockResolvedValue(
    Response.json({ user: { id: "user-1" } }, { status: 200 }),
  );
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

describe("auth route: account-based sign-in backoff", () => {
  it("rejects a locked account without calling Better Auth", async () => {
    mocks.getLoginRetryAfterSeconds.mockResolvedValue(45);

    const response = await POST(
      authRequest("sign-in/email", { email: " Member@Example.TEST ", password: "secret" }),
    );

    expect(response.status).toBe(429);
    expect(response.headers.get("retry-after")).toBe("45");
    expect(mocks.handler).not.toHaveBeenCalled();
    expect(await auditCalls()).toContainEqual(
      expect.objectContaining({
        action: "auth.login.rate_limited",
        outcome: "blocked",
        identifierHash: "hash:member@example.test",
      }),
    );
  });

  it("counts invalid credentials against the normalised account", async () => {
    mocks.handler.mockResolvedValue(
      Response.json({ code: "INVALID_EMAIL_OR_PASSWORD" }, { status: 401 }),
    );

    const response = await POST(
      authRequest("sign-in/email", { email: " Member@Example.TEST ", password: "secret" }),
    );

    expect(response.status).toBe(401);
    expect(mocks.recordLoginFailure).toHaveBeenCalledWith("member@example.test");
    expect(await auditCalls()).toContainEqual(
      expect.objectContaining({
        action: "auth.login.failed",
        outcome: "failure",
        identifierHash: "hash:member@example.test",
      }),
    );
  });

  it("does not count unverified-email responses as password failures", async () => {
    mocks.handler.mockResolvedValue(
      Response.json({ code: "EMAIL_NOT_VERIFIED" }, { status: 403 }),
    );

    await POST(authRequest("sign-in/email", { email: "member@example.test", password: "secret" }));

    expect(mocks.recordLoginFailure).not.toHaveBeenCalled();
  });

  it("clears the counter after a successful sign-in", async () => {
    await POST(authRequest("sign-in/email", { email: "Member@example.test", password: "secret" }));

    expect(mocks.recordLoginSuccess).toHaveBeenCalledWith("member@example.test");
    expect(await auditCalls()).toContainEqual(
      expect.objectContaining({
        action: "auth.login.succeeded",
        outcome: "success",
        actorUserId: "user-1",
      }),
    );
  });

  it("audits a library-level 429 as rate-limited without another failure", async () => {
    mocks.handler.mockResolvedValue(
      Response.json({ code: "TOO_MANY_REQUESTS" }, { status: 429 }),
    );

    await POST(authRequest("sign-in/email", { email: "member@example.test", password: "secret" }));

    expect(mocks.recordLoginFailure).not.toHaveBeenCalled();
    expect(await auditCalls()).toContainEqual(
      expect.objectContaining({
        action: "auth.login.rate_limited",
        outcome: "blocked",
      }),
    );
  });
});

describe("auth route: IP attribution", () => {
  it("does not use a shared IP bucket when no client IP can be attributed", async () => {
    await POST(authRequest("sign-in/email", { email: "member@example.test", password: "secret" }));

    expect(mocks.checkSharedRateLimit).not.toHaveBeenCalled();
  });

  it("attributes the client address from a forwarded chain when proxy ranges are declared", async () => {
    vi.stubEnv("TRUSTED_PROXY_HOPS", "1");
    vi.stubEnv("TRUSTED_PROXY_CIDRS", "198.51.100.0/24");

    await POST(
      forwardedRequest(
        "sign-in/email",
        { email: "member@example.test", password: "secret" },
        "1.2.3.4, 203.0.113.9",
      ),
    );

    expect(mocks.checkSharedRateLimit).toHaveBeenCalledWith(
      "auth-login-ip",
      "203.0.113.9",
      20,
      10 * 60 * 1000,
    );
  });

  it("cannot be steered onto a chosen address by prepending spoofed entries", async () => {
    vi.stubEnv("TRUSTED_PROXY_HOPS", "1");
    vi.stubEnv("TRUSTED_PROXY_CIDRS", "198.51.100.0/24, 10.0.0.0/8");

    // The attacker prepends as many addresses as they like. The walk still
    // stops at the first entry that is not a declared proxy, which is the peer
    // the proxy actually recorded — so the per-IP bucket cannot be rotated.
    await POST(
      forwardedRequest(
        "sign-in/email",
        { email: "member@example.test", password: "secret" },
        "1.1.1.1, 8.8.8.8, 203.0.113.9, 198.51.100.7, 10.226.90.65",
      ),
    );

    const buckets = mocks.checkSharedRateLimit.mock.calls.map(([, bucket]) => bucket);
    expect(buckets).toContain("203.0.113.9");
    expect(buckets).not.toContain("1.1.1.1");
    expect(buckets).not.toContain("8.8.8.8");
    expect(buckets).not.toContain("198.51.100.7");
    expect(buckets).not.toContain("10.226.90.65");
  });

  it("falls back to the shared bucket when a declared chain has no trusted ranges", async () => {
    vi.stubEnv("TRUSTED_PROXY_HOPS", "1");
    vi.stubEnv("TRUSTED_PROXY_CIDRS", "");

    await POST(
      forwardedRequest(
        "sign-in/email",
        { email: "member@example.test", password: "secret" },
        "203.0.113.9",
      ),
    );

    expect(mocks.checkSharedRateLimit).not.toHaveBeenCalledWith(
      "auth-login-ip",
      expect.anything(),
      expect.anything(),
      expect.anything(),
    );
  });

  it("blocks a throttled IP before calling Better Auth", async () => {
    vi.stubEnv("TRUSTED_PROXY_HOPS", "1");
    vi.stubEnv("TRUSTED_PROXY_CIDRS", "198.51.100.0/24");
    mocks.checkSharedRateLimit.mockResolvedValue({ allowed: false, retryAfterSeconds: 60 });

    const response = await POST(
      forwardedRequest(
        "sign-in/email",
        { email: "member@example.test", password: "secret" },
        "203.0.113.9",
      ),
    );

    expect(response.status).toBe(429);
    expect(mocks.handler).not.toHaveBeenCalled();
  });

  it("falls back to a capped global bucket for unattributed sign-ups", async () => {
    await POST(authRequest("sign-up/email", { email: "new@example.test", password: "secret" }));

    expect(mocks.checkSharedRateLimit).toHaveBeenCalledWith(
      "auth-signup-global",
      "global",
      100,
      60 * 60 * 1000,
    );
  });

  it("fails closed with 503 when the rate-limit store is unavailable", async () => {
    mocks.checkSharedRateLimit.mockRejectedValue(new Error("database unavailable"));
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);

    const response = await POST(
      forwardedRequest(
        "sign-up/email",
        { email: "new@example.test", password: "secret" },
        "203.0.113.9",
      ),
    );

    expect(response.status).toBe(503);
    expect(mocks.handler).not.toHaveBeenCalled();
    consoleError.mockRestore();
  });
});

describe("auth route: password reset and MFA limits", () => {
  it("limits reset requests per email before consulting Better Auth", async () => {
    mocks.checkSharedRateLimit.mockResolvedValueOnce({
      allowed: false,
      retryAfterSeconds: 120,
    });

    const response = await POST(
      authRequest("request-password-reset", { email: "member@example.test" }),
    );

    expect(response.status).toBe(429);
    expect(mocks.checkSharedRateLimit).toHaveBeenNthCalledWith(
      1,
      "auth-reset-email",
      "member@example.test",
      5,
      60 * 60 * 1000,
    );
    expect(mocks.handler).not.toHaveBeenCalled();
  });

  it("audits reset completion success and failure", async () => {
    await POST(authRequest("reset-password", { newPassword: "new-secret", token: "reset-token" }));
    mocks.handler.mockResolvedValue(Response.json({ message: "invalid" }, { status: 400 }));
    await POST(authRequest("reset-password", { newPassword: "new-secret", token: "bad-token" }));

    const calls = await auditCalls();
    expect(calls).toContainEqual(
      expect.objectContaining({ action: "auth.password-reset.completed", outcome: "success" }),
    );
    expect(calls).toContainEqual(
      expect.objectContaining({ action: "auth.password-reset.failed", outcome: "failure" }),
    );
    expect(JSON.stringify(calls)).not.toContain("reset-token");
    expect(JSON.stringify(calls)).not.toContain("new-secret");
  });

  it("audits MFA enrollment separately from verification", async () => {
    await POST(authRequest("two-factor/enable", { password: "secret" }));
    await POST(authRequest("two-factor/verify-totp", { code: "123456" }));

    const calls = await auditCalls();
    expect(calls).toContainEqual(
      expect.objectContaining({ action: "auth.mfa.enrolled", outcome: "success" }),
    );
    expect(calls).toContainEqual(
      expect.objectContaining({ action: "auth.mfa.verified", outcome: "success" }),
    );
    expect(JSON.stringify(calls)).not.toContain("123456");
  });

  it("hands the confirmed password to Better Auth without rewriting the body", async () => {
    await POST(
      authRequest("two-factor/enable", { password: "Correct Horse 12!", method: "totp" }),
    );

    // The wrapper reads the body to decide the method, so this is the request whose
    // payload the enrolment endpoint actually verifies.
    const forwarded = mocks.handler.mock.calls[0][0] as Request;
    expect(await forwarded.json()).toMatchObject({
      password: "Correct Horse 12!",
      method: "totp",
    });
  });

  it("refuses an enrolment for an account that has no password to confirm", async () => {
    mocks.getSession.mockResolvedValue({ user: { id: "user-1" } });
    mocks.hasPasswordCredential.mockResolvedValue(false);

    const response = await POST(
      authRequest("two-factor/enable", { password: "Used As A Probe", method: "totp" }),
    );

    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ code: "NO_PASSWORD_CREDENTIAL" });
    expect(mocks.hasPasswordCredential).toHaveBeenCalledWith("user-1");
    expect(mocks.handler).not.toHaveBeenCalled();
    expect(JSON.stringify(await auditCalls())).not.toContain("Used As A Probe");
  });

  it("still enrols when the credential read itself fails, leaving Better Auth to decide", async () => {
    mocks.getSession.mockResolvedValue({ user: { id: "user-1" } });
    mocks.hasPasswordCredential.mockRejectedValue(new Error("unreachable"));

    const response = await POST(
      authRequest("two-factor/enable", { password: "Correct Horse 12!", method: "totp" }),
    );

    expect(response.status).toBe(200);
    expect(mocks.handler).toHaveBeenCalled();
  });
});

describe("auth route: response metadata", () => {
  it("attaches a correlation id to auth responses", async () => {
    const response = await POST(authRequest("sign-in/email", { email: "member@example.test" }));

    expect(response.headers.get("x-request-id")).toBe("request-id");
  });

  it("delegates GET requests without adding auth throttles", async () => {
    const response = await GET(new Request("https://gym.example.test/api/auth/session"));

    expect(mocks.handler).toHaveBeenCalledTimes(1);
    expect(response.status).toBe(200);
    expect(mocks.checkSharedRateLimit).not.toHaveBeenCalled();
  });

  it("rejects an oversized auth body before it reaches Better Auth", async () => {
    const request = new Request("https://gym.example.test/api/auth/sign-in/email", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "content-length": String(16 * 1024 + 1),
      },
      body: "{}",
    });

    const response = await POST(request);

    expect(response.status).toBe(413);
    expect(mocks.handler).not.toHaveBeenCalled();
  });
});

describe("auth route: Google OAuth delegation", () => {
  it("delegates OAuth sign-in start without applying email throttles", async () => {
    const response = await POST(authRequest("sign-in/social", { provider: "google" }));

    expect(mocks.handler).toHaveBeenCalledTimes(1);
    expect(response.headers.get("x-request-id")).toBe("request-id");
    expect(mocks.checkSharedRateLimit).not.toHaveBeenCalled();
    expect(mocks.recordLoginFailure).not.toHaveBeenCalled();
    expect(mocks.recordLoginSuccess).not.toHaveBeenCalled();
  });

  it("passes the provider callback through with its redirect untouched", async () => {
    mocks.handler.mockResolvedValue(
      new Response(null, {
        status: 302,
        headers: { location: "https://gym.example.test/dashboard" },
      }),
    );

    const response = await GET(
      new Request("https://gym.example.test/api/auth/callback/google?code=code-1&state=state-1"),
    );

    expect(mocks.handler).toHaveBeenCalledTimes(1);
    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("https://gym.example.test/dashboard");
    expect(mocks.checkSharedRateLimit).not.toHaveBeenCalled();
  });

  it("preserves a cancelled-login error redirect", async () => {
    mocks.handler.mockResolvedValue(
      new Response(null, {
        status: 302,
        headers: { location: "https://gym.example.test/login?error=access_denied" },
      }),
    );

    const response = await GET(
      new Request("https://gym.example.test/api/auth/callback/google?state=state-1&error=access_denied"),
    );

    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe(
      "https://gym.example.test/login?error=access_denied",
    );
  });
});
