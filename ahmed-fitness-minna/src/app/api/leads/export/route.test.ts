import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({ toArray: vi.fn() }));

vi.mock("@/lib/mongodb", () => ({
  getLeadsCollection: vi.fn(async () => ({
    find: vi.fn(() => ({
      sort: vi.fn(() => ({
        limit: vi.fn(() => ({ toArray: db.toArray })),
      })),
    })),
  })),
}));

import { GET } from "./route";

const TOKEN = "test-export-token-1234567890";

function exportRequest(authorization?: string) {
  return new Request("http://localhost/api/leads/export", {
    headers: authorization ? { authorization } : undefined,
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("ADMIN_EXPORT_TOKEN", TOKEN);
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
  vi.unstubAllEnvs();
});

describe("GET /api/leads/export", () => {
  it("is hidden when no export token is configured", async () => {
    vi.stubEnv("ADMIN_EXPORT_TOKEN", "");
    const response = await GET(exportRequest("Bearer anything"));
    expect(response.status).toBe(404);
    expect(db.toArray).not.toHaveBeenCalled();
  });

  it("is hidden when the export token is shorter than 16 characters", async () => {
    vi.stubEnv("ADMIN_EXPORT_TOKEN", "short-token");
    const response = await GET(exportRequest("Bearer short-token"));
    expect(response.status).toBe(404);
  });

  it("rejects a missing or wrong bearer token", async () => {
    expect((await GET(exportRequest())).status).toBe(401);
    expect((await GET(exportRequest("Bearer wrong-token-123456"))).status).toBe(401);
    expect((await GET(exportRequest(`Basic ${TOKEN}`))).status).toBe(401);
    expect(db.toArray).not.toHaveBeenCalled();
  });

  it("returns a CSV attachment with hardened headers", async () => {
    const response = await GET(exportRequest(`Bearer ${TOKEN}`));
    const csv = await response.text();

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("text/csv; charset=utf-8");
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(response.headers.get("content-disposition")).toMatch(
      /^attachment; filename="leads-\d{4}-\d{2}-\d{2}\.csv"$/,
    );
    expect(csv).toContain('"created_at","name","phone","email","interest","message"');
    expect(csv).toContain('"Ada Okafor"');
    expect(csv).toContain('"ada@example.com"');
    expect(csv).toContain('"\'=HYPERLINK(""https://evil"")"');
  });

  it("returns 503 without leaking database errors", async () => {
    db.toArray.mockRejectedValueOnce(new Error("auth failed for user gym_admin"));

    const response = await GET(exportRequest(`Bearer ${TOKEN}`));
    const body = await response.json();

    expect(response.status).toBe(503);
    expect(body.message).toMatch(/export unavailable/i);
    expect(JSON.stringify(body)).not.toContain("gym_admin");
  });
});
