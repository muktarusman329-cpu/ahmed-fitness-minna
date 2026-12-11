import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({
  findOne: vi.fn(),
  insertOne: vi.fn(),
  updateOne: vi.fn(),
  toArray: vi.fn(),
}));

const limiter = vi.hoisted(() => ({
  checkSharedRateLimit: vi.fn(),
}));

vi.mock("@/lib/mongodb", () => ({
  getLeadsCollection: vi.fn(async () => ({
    findOne: db.findOne,
    insertOne: db.insertOne,
    updateOne: db.updateOne,
    find: vi.fn(() => ({
      sort: vi.fn(() => ({
        limit: vi.fn(() => ({ toArray: db.toArray })),
      })),
    })),
  })),
}));

vi.mock("@/server/shared-rate-limit", () => ({
  checkSharedRateLimit: limiter.checkSharedRateLimit,
}));

vi.mock("@/server/content", () => ({
  getContent: vi.fn(async () => ({
    brand: { shortName: "LAMAR FITNESS" },
    contact: { whatsappNumber: null },
    leadForm: { redirectToWhatsApp: false },
  })),
}));

vi.mock("@/server/membership-service", () => ({
  getPublishedMembershipPlans: vi.fn(async () => []),
}));

import { LEAD_MAX_BODY_BYTES } from "@/lib/request-body";
import { getContent } from "@/server/content";
import { POST } from "./route";

const validLead = {
  name: "Ada Okafor",
  phone: "0801 234 5678",
  email: "",
  interest: "general-enquiry",
  message: "",
  website: "",
};

function leadRequest(body: unknown, ip = "203.0.113.10") {
  return new Request("http://localhost/api/leads", {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": ip },
    body: JSON.stringify(body),
  });
}

function duplicateKeyError() {
  return Object.assign(new Error("E11000 duplicate key"), { code: 11000 });
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("TRUSTED_PROXY_HOPS", "1");
  // Attribution now requires the declared proxy ranges as well as the hop
  // count; a range that no fixture address falls in keeps every client
  // address untrusted, which is what these tests assert against.
  vi.stubEnv("TRUSTED_PROXY_CIDRS", "198.51.100.0/24");
  db.findOne.mockResolvedValue(null);
  db.insertOne.mockResolvedValue({ acknowledged: true });
  db.updateOne.mockResolvedValue({ modifiedCount: 1 });
  limiter.checkSharedRateLimit.mockResolvedValue({
    allowed: true,
    retryAfterSeconds: 0,
  });
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("POST /api/leads", () => {
  it("stores a normalized lead", async () => {
    const response = await POST(leadRequest(validLead));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toEqual({ ok: true, whatsappUrl: null });
    expect(db.insertOne).toHaveBeenCalledTimes(1);
    expect(db.insertOne).toHaveBeenCalledWith({
      name: "Ada Okafor",
      phone: "+2348012345678",
      interest: "general-enquiry",
      dedupeKey: JSON.stringify(["+2348012345678", "general-enquiry"]),
      createdAt: expect.any(Date),
    });
  });

  it("uses the trusted proxy address for the shared limiter", async () => {
    await POST(leadRequest(validLead, "203.0.113.42"));

    expect(limiter.checkSharedRateLimit).toHaveBeenCalledWith(
      "leads",
      "ip:203.0.113.42",
      5,
      10 * 60 * 1000,
    );
  });

  it("does not trust forwarded headers when no proxy is configured", async () => {
    vi.stubEnv("TRUSTED_PROXY_HOPS", "");

    await POST(leadRequest(validLead, "203.0.113.42"));

    expect(limiter.checkSharedRateLimit).toHaveBeenNthCalledWith(
      1,
      "leads",
      expect.stringMatching(/^visitor:[0-9a-f]{32}$/),
      5,
      10 * 60 * 1000,
    );
    expect(limiter.checkSharedRateLimit).toHaveBeenNthCalledWith(
      2,
      "leads-global",
      "global",
      300,
      10 * 60 * 1000,
    );
    expect(limiter.checkSharedRateLimit.mock.calls[0][1]).not.toBe(
      limiter.checkSharedRateLimit.mock.calls[1][1],
    );
  });

  it("isolates unattributed visitors instead of sharing one bucket", async () => {
    vi.stubEnv("TRUSTED_PROXY_HOPS", "");

    const first = new Request("http://localhost/api/leads", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "user-agent": "Visitor One Browser",
      },
      body: JSON.stringify(validLead),
    });
    const second = new Request("http://localhost/api/leads", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "user-agent": "Visitor Two Browser",
      },
      body: JSON.stringify(validLead),
    });

    await POST(first);
    await POST(second);

    const firstSubject = limiter.checkSharedRateLimit.mock.calls[0][1];
    const secondSubject = limiter.checkSharedRateLimit.mock.calls[2][1];
    expect(firstSubject).toMatch(/^visitor:/);
    expect(secondSubject).toMatch(/^visitor:/);
    expect(firstSubject).not.toBe(secondSubject);
  });

  it("blocks unattributed traffic when the capped global bucket is exhausted", async () => {
    vi.stubEnv("TRUSTED_PROXY_HOPS", "");
    limiter.checkSharedRateLimit
      .mockResolvedValueOnce({ allowed: true, retryAfterSeconds: 0 })
      .mockResolvedValueOnce({ allowed: false, retryAfterSeconds: 30 });

    const response = await POST(leadRequest(validLead, "203.0.113.42"));

    expect(response.status).toBe(429);
    expect(response.headers.get("retry-after")).toBe("30");
    expect(db.insertOne).not.toHaveBeenCalled();
  });

  it("checks for duplicates within the last 24 hours", async () => {
    const now = Date.now();
    await POST(leadRequest(validLead));

    const query = db.findOne.mock.calls[0][0];
    expect(query).toMatchObject({
      phone: "+2348012345678",
      interest: "general-enquiry",
    });
    expect(query.createdAt.$gte.getTime()).toBeGreaterThanOrEqual(now - 24 * 60 * 60 * 1000);
  });

  it("returns a quiet success for a recent duplicate without writing", async () => {
    db.findOne.mockResolvedValueOnce({ _id: "existing" });

    const response = await POST(leadRequest(validLead));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toEqual({ ok: true, duplicate: true });
    expect(db.insertOne).not.toHaveBeenCalled();
  });

  it("stops a concurrent duplicate that loses the unique-key race", async () => {
    db.findOne
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ _id: "winner", createdAt: new Date(), dedupeKey: "key" });
    db.insertOne.mockRejectedValueOnce(duplicateKeyError());

    const response = await POST(leadRequest(validLead));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toEqual({ ok: true, duplicate: true });
    expect(db.insertOne).toHaveBeenCalledTimes(1);
    expect(db.updateOne).not.toHaveBeenCalled();
  });

  it("replaces an expired dedupe key and stores the new lead", async () => {
    db.findOne
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({
        _id: "old",
        createdAt: new Date(Date.now() - 25 * 60 * 60 * 1000),
        dedupeKey: "key",
      });
    db.insertOne.mockRejectedValueOnce(duplicateKeyError());

    const response = await POST(leadRequest(validLead));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toEqual({ ok: true, whatsappUrl: null });
    expect(db.updateOne).toHaveBeenCalledTimes(1);
    expect(db.insertOne).toHaveBeenCalledTimes(2);
  });

  it("returns field errors for invalid input", async () => {
    const response = await POST(
      leadRequest({ name: "A", phone: "123", interest: "gold" }),
    );
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body.ok).toBe(false);
    expect(body.errors).toMatchObject({
      name: expect.any(String),
      phone: expect.any(String),
      interest: expect.any(String),
    });
    expect(db.insertOne).not.toHaveBeenCalled();
  });

  it("rejects an oversized body before rate limiting", async () => {
    const request = new Request("http://localhost/api/leads", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "content-length": String(LEAD_MAX_BODY_BYTES + 1),
      },
      body: "{}",
    });

    const response = await POST(request);
    const body = await response.json();

    expect(response.status).toBe(413);
    expect(body.message).toMatch(/too large/i);
    expect(limiter.checkSharedRateLimit).not.toHaveBeenCalled();
    expect(db.insertOne).not.toHaveBeenCalled();
  });

  it("rejects an oversized stream with no Content-Length", async () => {
    const request = leadRequest({ ...validLead, message: "x".repeat(LEAD_MAX_BODY_BYTES) });
    expect(request.headers.get("content-length")).toBeNull();

    const response = await POST(request);

    expect(response.status).toBe(413);
    expect(db.insertOne).not.toHaveBeenCalled();
  });

  it("returns a safe message for malformed JSON", async () => {
    const request = new Request("http://localhost/api/leads", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.11" },
      body: "{not json",
    });

    const response = await POST(request);
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body.ok).toBe(false);
    expect(body.message).toMatch(/send the form again/i);
  });

  it("pretends to succeed when the honeypot is filled", async () => {
    const response = await POST(
      leadRequest({ ...validLead, website: "https://spam.example" }, "203.0.113.12"),
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toEqual({ ok: true });
    expect(db.findOne).not.toHaveBeenCalled();
    expect(db.insertOne).not.toHaveBeenCalled();
  });

  it("returns 429 when the shared limiter blocks the address", async () => {
    limiter.checkSharedRateLimit.mockResolvedValueOnce({
      allowed: false,
      retryAfterSeconds: 600,
    });

    const response = await POST(leadRequest({ name: "A" }, "203.0.113.13"));

    expect(response.status).toBe(429);
    expect(response.headers.get("retry-after")).toBe("600");
    expect(db.findOne).not.toHaveBeenCalled();
  });

  it("returns 503 when the shared limiter is unavailable", async () => {
    limiter.checkSharedRateLimit.mockRejectedValueOnce(new Error("mongo down"));

    const response = await POST(leadRequest(validLead, "203.0.113.14"));
    const body = await response.json();

    expect(response.status).toBe(503);
    expect(body.message).toMatch(/temporarily unavailable/i);
    expect(JSON.stringify(body)).not.toContain("mongo down");
    expect(db.findOne).not.toHaveBeenCalled();
  });

  it("returns 503 when the duplicate lookup fails", async () => {
    db.findOne.mockRejectedValueOnce(new Error("connection refused"));

    const response = await POST(leadRequest(validLead, "203.0.113.16"));
    const body = await response.json();

    expect(response.status).toBe(503);
    expect(body.ok).toBe(false);
    expect(body.message).toMatch(/try again later/i);
    expect(JSON.stringify(body)).not.toContain("connection refused");
    expect(db.insertOne).not.toHaveBeenCalled();
  });

  it("returns 503 when the public settings database is unavailable", async () => {
    vi.mocked(getContent).mockRejectedValueOnce(new Error("database details"));

    const response = await POST(leadRequest(validLead, "203.0.113.18"));
    const body = await response.json();

    expect(response.status).toBe(503);
    expect(body.message).toMatch(/temporarily unavailable/i);
    expect(JSON.stringify(body)).not.toContain("database details");
    expect(db.findOne).not.toHaveBeenCalled();
  });

  it("returns 503 when the insert fails for another reason", async () => {
    db.insertOne.mockRejectedValueOnce(new Error("write concern failed"));

    const response = await POST(leadRequest(validLead, "203.0.113.17"));
    const body = await response.json();

    expect(response.status).toBe(503);
    expect(JSON.stringify(body)).not.toContain("write concern");
  });
});
