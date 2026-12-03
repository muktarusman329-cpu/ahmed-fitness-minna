import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({
  findOne: vi.fn(),
  insertOne: vi.fn(),
  toArray: vi.fn(),
}));

vi.mock("@/lib/mongodb", () => ({
  getLeadsCollection: vi.fn(async () => ({
    findOne: db.findOne,
    insertOne: db.insertOne,
    find: vi.fn(() => ({
      sort: vi.fn(() => ({
        limit: vi.fn(() => ({ toArray: db.toArray })),
      })),
    })),
  })),
}));

vi.mock("@/server/content", () => ({
  getContent: vi.fn(async () => ({
    brand: { shortName: "AHMED FITNESS" },
    contact: { whatsappNumber: null },
    leadForm: { redirectToWhatsApp: false },
  })),
}));

vi.mock("@/server/membership-service", () => ({
  getPublishedMembershipPlans: vi.fn(async () => []),
}));

import { resetRateLimits } from "@/lib/rateLimit";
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

beforeEach(() => {
  vi.clearAllMocks();
  resetRateLimits();
  db.findOne.mockResolvedValue(null);
  db.insertOne.mockResolvedValue({ acknowledged: true });
  vi.spyOn(console, "error").mockImplementation(() => undefined);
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
      createdAt: expect.any(Date),
    });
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

  it("rate limits after five attempts from one address", async () => {
    const invalid = leadRequest({ name: "A" }, "203.0.113.13");
    for (let attempt = 0; attempt < 5; attempt += 1) {
      expect((await POST(invalid.clone() as Request)).status).toBe(400);
    }

    const response = await POST(invalid.clone() as Request);
    expect(response.status).toBe(429);
    const retryAfter = Number(response.headers.get("retry-after"));
    expect(retryAfter).toBeGreaterThan(0);
    expect(retryAfter).toBeLessThanOrEqual(600);
    expect(db.insertOne).not.toHaveBeenCalled();
  });

  it("does not rate limit other addresses", async () => {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      await POST(leadRequest({ name: "A" }, "203.0.113.14"));
    }

    const response = await POST(leadRequest(validLead, "203.0.113.15"));
    expect(response.status).toBe(200);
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

  it("returns 503 when the insert fails", async () => {
    db.insertOne.mockRejectedValueOnce(new Error("write concern failed"));

    const response = await POST(leadRequest(validLead, "203.0.113.17"));
    const body = await response.json();

    expect(response.status).toBe(503);
    expect(JSON.stringify(body)).not.toContain("write concern");
  });
});
