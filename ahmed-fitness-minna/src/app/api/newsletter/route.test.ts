import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const limiter = vi.hoisted(() => ({ checkSharedRateLimit: vi.fn() }));
const service = vi.hoisted(() => ({ subscribeToNewsletter: vi.fn() }));

vi.mock("@/server/shared-rate-limit", () => ({
  checkSharedRateLimit: limiter.checkSharedRateLimit,
}));
vi.mock("@/server/newsletter", () => ({
  subscribeToNewsletter: service.subscribeToNewsletter,
}));

import { POST } from "./route";

function signupRequest(
  body: Record<string, unknown>,
  headers: Record<string, string> = {},
): Request {
  return new Request("https://gym.example.test/api/newsletter", {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
}

const validBody = { email: "member@example.test", consent: true, source: "footer" };

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("TRUSTED_PROXY_HOPS", "");
  limiter.checkSharedRateLimit.mockResolvedValue({ allowed: true, retryAfterSeconds: 0 });
  service.subscribeToNewsletter.mockResolvedValue({ status: "pending" });
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("POST /api/newsletter", () => {
  it("returns the same confirmation message whether the address is new or existing", async () => {
    const first = await POST(signupRequest(validBody));
    const second = await POST(signupRequest(validBody));
    const firstBody = await first.json();
    const secondBody = await second.json();

    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(firstBody).toEqual(secondBody);
    expect(firstBody).toEqual({
      ok: true,
      message: "Check your inbox to confirm your subscription.",
    });
    expect(firstBody).not.toHaveProperty("duplicate");
    expect(service.subscribeToNewsletter).toHaveBeenCalledTimes(2);
  });

  it("rate limits per visitor and applies a capped global fallback without a proxy", async () => {
    await POST(signupRequest(validBody));

    expect(limiter.checkSharedRateLimit).toHaveBeenNthCalledWith(
      1,
      "newsletter",
      expect.stringMatching(/^visitor:[0-9a-f]{32}$/),
      3,
      10 * 60 * 1000,
    );
    expect(limiter.checkSharedRateLimit).toHaveBeenNthCalledWith(
      2,
      "newsletter-global",
      "global",
      200,
      10 * 60 * 1000,
    );
  });

  it("uses the trusted client IP when proxy attribution is configured", async () => {
    vi.stubEnv("TRUSTED_PROXY_HOPS", "1");
    vi.stubEnv("TRUSTED_PROXY_CIDRS", "198.51.100.0/24");

    await POST(
      signupRequest(validBody, { "x-forwarded-for": "1.2.3.4, 203.0.113.9" }),
    );

    expect(limiter.checkSharedRateLimit).toHaveBeenCalledWith(
      "newsletter",
      "ip:203.0.113.9",
      3,
      10 * 60 * 1000,
    );
    expect(limiter.checkSharedRateLimit).toHaveBeenCalledTimes(1);
  });

  it("rejects a throttled visitor before saving anything", async () => {
    limiter.checkSharedRateLimit.mockResolvedValueOnce({
      allowed: false,
      retryAfterSeconds: 120,
    });

    const response = await POST(signupRequest(validBody));

    expect(response.status).toBe(429);
    expect(service.subscribeToNewsletter).not.toHaveBeenCalled();
  });

  it("quietly accepts a honeypot submission without saving", async () => {
    const response = await POST(
      signupRequest({ ...validBody, website: "https://spam.example" }),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
    expect(service.subscribeToNewsletter).not.toHaveBeenCalled();
  });

  it("returns field errors when the service rejects invalid input", async () => {
    const { ZodError } = await import("zod");
    service.subscribeToNewsletter.mockRejectedValueOnce(
      new ZodError([
        { code: "custom", path: ["email"], message: "Enter a valid email address." },
      ]),
    );

    const response = await POST(
      signupRequest({ email: "not-an-email", consent: false }),
    );
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body.errors).toMatchObject({ email: expect.any(String) });
  });
});
