import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const limiter = vi.hoisted(() => ({ checkSharedRateLimit: vi.fn() }));
const service = vi.hoisted(() => ({ confirmNewsletterSubscription: vi.fn() }));

vi.mock("@/server/shared-rate-limit", () => ({
  checkSharedRateLimit: limiter.checkSharedRateLimit,
}));
vi.mock("@/server/newsletter", () => ({
  confirmNewsletterSubscription: service.confirmNewsletterSubscription,
}));

import { POST } from "./route";

const TOKEN = "a".repeat(64);

function confirmRequest(
  body: unknown,
  headers: Record<string, string> = {},
): Request {
  return new Request("https://gym.example.test/api/newsletter/confirm", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      origin: "https://gym.example.test",
      ...headers,
    },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://gym.example.test");
  vi.stubEnv("TRUSTED_PROXY_HOPS", "");
  limiter.checkSharedRateLimit.mockResolvedValue({ allowed: true, retryAfterSeconds: 0 });
  service.confirmNewsletterSubscription.mockResolvedValue(true);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("POST /api/newsletter/confirm", () => {
  it("confirms a valid single-use token", async () => {
    const response = await POST(confirmRequest({ token: TOKEN }));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toEqual({ ok: true, message: "Your subscription is confirmed." });
    expect(service.confirmNewsletterSubscription).toHaveBeenCalledWith(TOKEN);
  });

  it("returns a generic invalid link message for an expired or reused token", async () => {
    service.confirmNewsletterSubscription.mockResolvedValue(false);

    const response = await POST(confirmRequest({ token: TOKEN }));
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body.ok).toBe(false);
    expect(body.message).toMatch(/not valid or has expired/i);
  });

  it("rejects a malformed token without touching the database", async () => {
    const response = await POST(confirmRequest({ token: "not-a-token" }));

    expect(response.status).toBe(400);
    expect(service.confirmNewsletterSubscription).not.toHaveBeenCalled();
  });

  it("rejects an untrusted origin", async () => {
    const response = await POST(
      confirmRequest({ token: TOKEN }, { origin: "https://evil.example" }),
    );

    expect(response.status).toBe(403);
    expect(service.confirmNewsletterSubscription).not.toHaveBeenCalled();
  });

  it("rate limits per visitor", async () => {
    limiter.checkSharedRateLimit.mockResolvedValueOnce({
      allowed: false,
      retryAfterSeconds: 60,
    });

    const response = await POST(confirmRequest({ token: TOKEN }));

    expect(response.status).toBe(429);
    expect(service.confirmNewsletterSubscription).not.toHaveBeenCalled();
  });
});
