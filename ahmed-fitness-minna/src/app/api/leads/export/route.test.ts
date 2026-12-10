import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextResponse } from "next/server";

const db = vi.hoisted(() => ({ toArray: vi.fn() }));
const auth = vi.hoisted(() => ({ requireApiPermission: vi.fn() }));
const limiter = vi.hoisted(() => ({ checkSharedRateLimit: vi.fn() }));
const audit = vi.hoisted(() => ({
  createRequestId: vi.fn(() => "export-request-id"),
  recordSecurityAudit: vi.fn(),
}));

vi.mock("@/lib/mongodb", () => ({
  getLeadsCollection: vi.fn(async () => ({
    find: vi.fn(() => ({
      sort: vi.fn(() => ({
        limit: vi.fn(() => ({ toArray: db.toArray })),
      })),
    })),
  })),
}));
vi.mock("@/server/authz", () => ({
  requireApiPermission: auth.requireApiPermission,
}));
vi.mock("@/server/shared-rate-limit", () => ({
  checkSharedRateLimit: limiter.checkSharedRateLimit,
}));
vi.mock("@/server/security-audit", () => ({
  createRequestId: audit.createRequestId,
  recordSecurityAudit: audit.recordSecurityAudit,
}));

import { GET } from "./route";

const actor = {
  userId: "admin-1",
  name: "Admin",
  email: "admin@example.test",
  role: "Administrator",
  permissions: ["leads:read"],
  twoFactorEnabled: true,
};

function exportRequest(headers: Record<string, string> = {}) {
  return new Request("https://gym.example.test/api/leads/export", { headers });
}

beforeEach(() => {
  vi.clearAllMocks();
  auth.requireApiPermission.mockResolvedValue({ actor });
  limiter.checkSharedRateLimit.mockResolvedValue({ allowed: true, retryAfterSeconds: 0 });
  audit.recordSecurityAudit.mockResolvedValue(undefined);
  db.toArray.mockResolvedValue([
    {
      name: "Ada Okafor",
      phone: "+2348012345678",
      email: "ada@example.com",
      interest: "premium",
      message: '=HYPERLINK("https://evil")',
      createdAt: new Date("2026-03-04T05:06:07.000Z"),
    },
  ]);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("GET /api/leads/export", () => {
  it("requires a live session with leads:read and MFA", async () => {
    auth.requireApiPermission.mockResolvedValue({
      response: NextResponse.json({ ok: false, message: "Authentication required." }, { status: 401 }),
    });

    const response = await GET(exportRequest({ authorization: "Bearer old-static-token-123456" }));

    expect(response.status).toBe(401);
    expect(auth.requireApiPermission).toHaveBeenCalledWith(expect.any(Headers), "leads:read");
    expect(db.toArray).not.toHaveBeenCalled();
    expect(audit.recordSecurityAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "leads.export.failed",
        outcome: "failure",
      }),
    );
  });

  it("does not allow an old bearer token to bypass the session guard", async () => {
    auth.requireApiPermission.mockResolvedValue({
      response: NextResponse.json({ ok: false, message: "Authentication required." }, { status: 401 }),
    });

    const response = await GET(exportRequest({ authorization: "Bearer test-export-token-1234567890" }));

    expect(response.status).toBe(401);
    expect(db.toArray).not.toHaveBeenCalled();
  });

  it("blocks a session without permission and audits it", async () => {
    auth.requireApiPermission.mockResolvedValue({
      response: NextResponse.json({ ok: false, message: "You do not have permission." }, { status: 403 }),
    });

    const response = await GET(exportRequest());

    expect(response.status).toBe(403);
    expect(audit.recordSecurityAudit).toHaveBeenCalledWith(
      expect.objectContaining({ action: "leads.export.failed", outcome: "blocked" }),
    );
  });

  it("rate limits exports per actor", async () => {
    limiter.checkSharedRateLimit.mockResolvedValue({ allowed: false, retryAfterSeconds: 90 });

    const response = await GET(exportRequest());

    expect(response.status).toBe(429);
    expect(response.headers.get("retry-after")).toBe("90");
    expect(limiter.checkSharedRateLimit).toHaveBeenCalledWith(
      "leads-export",
      "admin-1",
      3,
      15 * 60 * 1000,
    );
    expect(db.toArray).not.toHaveBeenCalled();
    expect(audit.recordSecurityAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "leads.export.failed",
        outcome: "blocked",
        actorUserId: "admin-1",
      }),
    );
  });

  it("fails closed when the export limiter is unavailable", async () => {
    limiter.checkSharedRateLimit.mockRejectedValue(new Error("mongo unavailable"));

    const response = await GET(exportRequest());

    expect(response.status).toBe(503);
    expect(db.toArray).not.toHaveBeenCalled();
  });

  it("returns a minimal CSV attachment with hardened headers", async () => {
    const response = await GET(exportRequest());
    const csv = await response.text();

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("text/csv; charset=utf-8");
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(response.headers.get("content-disposition")).toMatch(
      /^attachment; filename="leads-\d{4}-\d{2}-\d{2}\.csv"$/,
    );
    expect(csv).toContain('"created_at","name","phone","email","interest"');
    expect(csv).toContain('"Ada Okafor"');
    expect(csv).toContain('"ada@example.com"');
    expect(csv).not.toContain("message");
    expect(csv).not.toContain("HYPERLINK");
    expect(audit.recordSecurityAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "leads.export.succeeded",
        outcome: "success",
        actorUserId: "admin-1",
      }),
    );
  });

  it("returns 503 without leaking database errors", async () => {
    db.toArray.mockRejectedValueOnce(new Error("auth failed for user gym_admin"));

    const response = await GET(exportRequest());
    const body = await response.json();

    expect(response.status).toBe(503);
    expect(body.message).toMatch(/export unavailable/i);
    expect(JSON.stringify(body)).not.toContain("gym_admin");
    expect(audit.recordSecurityAudit).toHaveBeenCalledWith(
      expect.objectContaining({ action: "leads.export.failed", outcome: "failure" }),
    );
  });
});
