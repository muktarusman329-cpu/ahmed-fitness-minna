import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { hashAuditIdentifier, recordSecurityAudit } from "./security-audit";

const auditState = vi.hoisted(() => ({
  writeAuditEntry: vi.fn(),
}));

vi.mock("@/server/identity", () => ({
  writeAuditEntry: auditState.writeAuditEntry,
}));

afterEach(() => {
  vi.unstubAllEnvs();
});

beforeEach(() => {
  vi.clearAllMocks();
  auditState.writeAuditEntry.mockResolvedValue(undefined);
});

describe("security audit identifiers", () => {
  it("hashes identifiers without storing the raw value", () => {
    vi.stubEnv("BETTER_AUTH_SECRET", "audit-test-secret");
    const hash = hashAuditIdentifier(" Member@Example.TEST ");

    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hash).toBe(hashAuditIdentifier("member@example.test"));
    expect(hash).not.toContain("member");
    expect(hash).not.toContain("@");
    expect(hash).not.toBe(hashAuditIdentifier("other@example.test"));
  });
});

describe("recordSecurityAudit", () => {
  it("records actor, outcome, request id and an attributed IP", async () => {
    vi.stubEnv("TRUSTED_PROXY_HOPS", "1");
    vi.stubEnv("TRUSTED_PROXY_CIDRS", "198.51.100.0/24");
    const headers = new Headers({
      "x-forwarded-for": "198.51.100.7, 203.0.113.9",
      authorization: "Bearer should-never-be-logged",
    });

    await recordSecurityAudit({
      action: "auth.login.failed",
      outcome: "failure",
      requestId: "request-123",
      actorUserId: null,
      identifierHash: "a".repeat(64),
      headers,
    });

    expect(auditState.writeAuditEntry).toHaveBeenCalledTimes(1);
    const entry = auditState.writeAuditEntry.mock.calls[0][0] as Record<string, unknown>;
    expect(entry).toEqual({
      actorUserId: null,
      action: "auth.login.failed",
      outcome: "failure",
      requestId: "request-123",
      identifierHash: "a".repeat(64),
      ipAddress: "203.0.113.9",
    });
    expect(entry).not.toHaveProperty("email");
    expect(entry).not.toHaveProperty("password");
    expect(entry).not.toHaveProperty("token");
    expect(entry).not.toHaveProperty("authorization");
    expect(JSON.stringify(entry)).not.toContain("should-never-be-logged");
  });

  it("omits the IP when no trusted proxy topology is configured", async () => {
    vi.stubEnv("TRUSTED_PROXY_HOPS", "");
    const headers = new Headers({ "x-forwarded-for": "203.0.113.9" });

    await recordSecurityAudit({
      action: "auth.login.succeeded",
      outcome: "success",
      requestId: "request-456",
      headers,
    });

    const entry = auditState.writeAuditEntry.mock.calls[0][0] as Record<string, unknown>;
    expect(entry).not.toHaveProperty("ipAddress");
  });

  it("never lets an audit write failure break authentication", async () => {
    auditState.writeAuditEntry.mockRejectedValue(new Error("database unavailable"));
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);

    await expect(
      recordSecurityAudit({
        action: "auth.signup.failed",
        outcome: "failure",
        requestId: "request-789",
        headers: new Headers(),
      }),
    ).resolves.toBeUndefined();

    expect(consoleError).toHaveBeenCalledWith(
      "Security audit write failed:",
      "Error",
    );
    consoleError.mockRestore();
  });
});
