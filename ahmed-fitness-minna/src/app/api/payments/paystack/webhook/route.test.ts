import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createHmac } from "node:crypto";

const processEvent = vi.hoisted(() => vi.fn());

vi.mock("@/server/membership-payments", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/server/membership-payments")>();
  return { ...actual, processPaystackWebhookEvent: processEvent };
});

import { POST } from "./route";

const SECRET = "sk_test_webhook_secret_value";
const MAX_BYTES = 64 * 1024;

function sign(body: string, secret = SECRET): string {
  return createHmac("sha512", secret).update(body, "utf8").digest("hex");
}

function webhookRequest(body: string, signature?: string) {
  return new Request("http://localhost/api/payments/paystack/webhook", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(signature ? { "x-paystack-signature": signature } : {}),
    },
    body,
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  processEvent.mockReset().mockResolvedValue("ignored");
  vi.stubEnv("PAYSTACK_SECRET_KEY", SECRET);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("POST /api/payments/paystack/webhook", () => {
  it("is unavailable when the webhook secret is not configured", async () => {
    vi.stubEnv("PAYSTACK_SECRET_KEY", "");
    const body = JSON.stringify({ event: "charge.success", data: { reference: "AF-1" } });

    const response = await POST(webhookRequest(body, sign(body)));

    expect(response.status).toBe(503);
    expect(processEvent).not.toHaveBeenCalled();
  });

  it("rejects a missing signature and does not process the event", async () => {
    const body = JSON.stringify({ event: "charge.success", data: { reference: "AF-1" } });

    const response = await POST(webhookRequest(body));

    expect(response.status).toBe(401);
    expect(processEvent).not.toHaveBeenCalled();
  });

  it("rejects a signature computed with the wrong secret", async () => {
    const body = JSON.stringify({ event: "charge.success", data: { reference: "AF-1" } });
    const wrongSignature = sign(body, "sk_test_attacker_secret");

    const response = await POST(webhookRequest(body, wrongSignature));

    expect(response.status).toBe(401);
    expect(processEvent).not.toHaveBeenCalled();
  });

  it("rejects an oversized payload before processing", async () => {
    const body = "x".repeat(MAX_BYTES + 1);

    const response = await POST(webhookRequest(body, sign(body)));

    expect(response.status).toBe(413);
    expect(processEvent).not.toHaveBeenCalled();
  });

  it("rejects a signed but malformed JSON body", async () => {
    const body = "{not valid json";

    const response = await POST(webhookRequest(body, sign(body)));

    expect(response.status).toBe(400);
    expect(processEvent).not.toHaveBeenCalled();
  });

  it("acks a correctly signed event and passes the parsed payload on", async () => {
    const event = { event: "charge.success", data: { reference: "AF-1" } };
    const body = JSON.stringify(event);

    const response = await POST(webhookRequest(body, sign(body)));
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(payload).toEqual({ ok: true });
    expect(processEvent).toHaveBeenCalledWith(event);
  });

  it("returns 503 without leaking the processing error", async () => {
    processEvent.mockRejectedValueOnce(new Error("database credentials rejected"));
    const body = JSON.stringify({ event: "charge.success", data: { reference: "AF-1" } });

    const response = await POST(webhookRequest(body, sign(body)));
    const payload = await response.json();

    expect(response.status).toBe(503);
    expect(payload.ok).toBe(false);
    expect(JSON.stringify(payload)).not.toContain("credentials");
  });
});
