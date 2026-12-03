import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextResponse } from "next/server";

const authz = vi.hoisted(() => ({
  requireApiRole: vi.fn<(...args: unknown[]) => Promise<unknown>>(),
  hasTrustedMutationOrigin: vi.fn<(...args: unknown[]) => boolean>(),
}));
const limiter = vi.hoisted(() => ({
  checkSharedRateLimit: vi.fn<
    (...args: unknown[]) => Promise<{ allowed: boolean; retryAfterSeconds?: number }>
  >(),
}));
const payments = vi.hoisted(() => ({
  initializeMemberCheckout: vi.fn<(...args: unknown[]) => Promise<unknown>>(),
  verifyMemberPayment: vi.fn<(...args: unknown[]) => Promise<unknown>>(),
}));
const membership = vi.hoisted(() => ({
  cancelMemberSubscription: vi.fn<(...args: unknown[]) => Promise<unknown>>(),
}));

vi.mock("@/server/authz", () => ({
  requireApiRole: authz.requireApiRole,
  hasTrustedMutationOrigin: authz.hasTrustedMutationOrigin,
}));
vi.mock("@/server/shared-rate-limit", () => ({
  checkSharedRateLimit: limiter.checkSharedRateLimit,
}));
vi.mock("@/server/membership-payments", () => ({
  initializeMemberCheckout: payments.initializeMemberCheckout,
  verifyMemberPayment: payments.verifyMemberPayment,
}));
vi.mock("@/server/membership-service", () => ({
  cancelMemberSubscription: membership.cancelMemberSubscription,
}));

import { POST as checkoutPost } from "./checkout/route";
import { POST as verifyPost } from "./verify/route";
import { PATCH as cancelPatch } from "./subscriptions/[subscriptionId]/route";

const actor = {
  userId: "member-self",
  name: "Self Member",
  email: "self@example.com",
  role: "Member" as const,
  permissions: [],
  twoFactorEnabled: true,
};

function unauthorized() {
  return NextResponse.json({ ok: false, message: "Authentication required." }, { status: 401 });
}
function forbidden() {
  return NextResponse.json({ ok: false, message: "You do not have permission." }, { status: 403 });
}

const checkoutBody = {
  planId: "507f1f77bcf86cd799439011",
  idempotencyKey: "123e4567-e89b-12d3-a456-426614174000",
};

function checkoutRequest() {
  return new Request("http://localhost/api/member/membership/checkout", {
    method: "POST",
    headers: { "content-type": "application/json", origin: "https://gym.example" },
    body: JSON.stringify(checkoutBody),
  });
}

function verifyRequest() {
  return new Request("http://localhost/api/member/membership/verify", {
    method: "POST",
    headers: { "content-type": "application/json", origin: "https://gym.example" },
    body: JSON.stringify({ reference: "AF-0123456789abcdef0123" }),
  });
}

const cancelContext = {
  params: Promise.resolve({ subscriptionId: "507f1f77bcf86cd799439011" }),
};

function cancelRequest() {
  return new Request("http://localhost/api/member/membership/subscriptions/x", {
    method: "PATCH",
    headers: { "content-type": "application/json", origin: "https://gym.example" },
  });
}

function resetDefaults() {
  authz.requireApiRole.mockReset().mockResolvedValue({ actor });
  authz.hasTrustedMutationOrigin.mockReset().mockReturnValue(true);
  limiter.checkSharedRateLimit
    .mockReset()
    .mockResolvedValue({ allowed: true, retryAfterSeconds: 0 });
  payments.initializeMemberCheckout.mockReset();
  payments.verifyMemberPayment.mockReset();
  membership.cancelMemberSubscription.mockReset();
  vi.spyOn(console, "error").mockImplementation(() => undefined);
}

beforeEach(() => {
  vi.clearAllMocks();
  resetDefaults();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("checkout route protection", () => {
  it("rejects a signed-out caller before touching the guard or service", async () => {
    authz.requireApiRole.mockResolvedValue({ response: unauthorized() });

    const response = await checkoutPost(checkoutRequest());

    expect(response.status).toBe(401);
    expect(authz.hasTrustedMutationOrigin).not.toHaveBeenCalled();
    expect(payments.initializeMemberCheckout).not.toHaveBeenCalled();
  });

  it("rejects a caller with the wrong role", async () => {
    authz.requireApiRole.mockResolvedValue({ response: forbidden() });

    const response = await checkoutPost(checkoutRequest());

    expect(response.status).toBe(403);
    expect(payments.initializeMemberCheckout).not.toHaveBeenCalled();
  });

  it("treats a suspended member as unauthenticated (401) and does not check out", async () => {
    authz.requireApiRole.mockResolvedValue({ response: unauthorized() });

    const response = await checkoutPost(checkoutRequest());

    expect(response.status).toBe(401);
    expect(payments.initializeMemberCheckout).not.toHaveBeenCalled();
  });

  it("rejects an untrusted origin before the rate limiter", async () => {
    authz.hasTrustedMutationOrigin.mockReturnValue(false);

    const response = await checkoutPost(checkoutRequest());

    expect(response.status).toBe(403);
    expect(limiter.checkSharedRateLimit).not.toHaveBeenCalled();
    expect(payments.initializeMemberCheckout).not.toHaveBeenCalled();
  });

  it("returns 429 with Retry-After when rate limited", async () => {
    limiter.checkSharedRateLimit.mockResolvedValue({ allowed: false, retryAfterSeconds: 42 });

    const response = await checkoutPost(checkoutRequest());

    expect(response.status).toBe(429);
    expect(response.headers.get("retry-after")).toBe("42");
    expect(payments.initializeMemberCheckout).not.toHaveBeenCalled();
  });

  it("starts checkout for an authenticated member within limits", async () => {
    payments.initializeMemberCheckout.mockResolvedValue({
      reference: "AF-abc",
      status: "pending",
      authorizationUrl: "https://checkout.paystack.com/abc",
    });

    const response = await checkoutPost(checkoutRequest());

    expect(response.status).toBe(201);
    expect(payments.initializeMemberCheckout).toHaveBeenCalledTimes(1);
  });
});

describe("verify route protection", () => {
  it("rejects a signed-out caller", async () => {
    authz.requireApiRole.mockResolvedValue({ response: unauthorized() });

    const response = await verifyPost(verifyRequest());

    expect(response.status).toBe(401);
    expect(payments.verifyMemberPayment).not.toHaveBeenCalled();
  });

  it("rejects a caller with the wrong role", async () => {
    authz.requireApiRole.mockResolvedValue({ response: forbidden() });

    const response = await verifyPost(verifyRequest());

    expect(response.status).toBe(403);
    expect(payments.verifyMemberPayment).not.toHaveBeenCalled();
  });

  it("treats a suspended member as unauthenticated (401)", async () => {
    authz.requireApiRole.mockResolvedValue({ response: unauthorized() });

    const response = await verifyPost(verifyRequest());

    expect(response.status).toBe(401);
    expect(payments.verifyMemberPayment).not.toHaveBeenCalled();
  });

  it("rejects an untrusted origin before the rate limiter", async () => {
    authz.hasTrustedMutationOrigin.mockReturnValue(false);

    const response = await verifyPost(verifyRequest());

    expect(response.status).toBe(403);
    expect(limiter.checkSharedRateLimit).not.toHaveBeenCalled();
    expect(payments.verifyMemberPayment).not.toHaveBeenCalled();
  });

  it("returns 429 with Retry-After when rate limited", async () => {
    limiter.checkSharedRateLimit.mockResolvedValue({ allowed: false, retryAfterSeconds: 7 });

    const response = await verifyPost(verifyRequest());

    expect(response.status).toBe(429);
    expect(response.headers.get("retry-after")).toBe("7");
    expect(payments.verifyMemberPayment).not.toHaveBeenCalled();
  });

  it("verifies for an authenticated member within limits", async () => {
    payments.verifyMemberPayment.mockResolvedValue({
      status: "succeeded",
      reference: "AF-0123456789abcdef0123",
    });

    const response = await verifyPost(verifyRequest());
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(payload).toMatchObject({ status: "succeeded" });
    expect(payments.verifyMemberPayment).toHaveBeenCalledTimes(1);
  });
});

describe("cancel route protection", () => {
  it("rejects a signed-out caller", async () => {
    authz.requireApiRole.mockResolvedValue({ response: unauthorized() });

    const response = await cancelPatch(cancelRequest(), cancelContext);

    expect(response.status).toBe(401);
    expect(membership.cancelMemberSubscription).not.toHaveBeenCalled();
  });

  it("rejects a caller with the wrong role", async () => {
    authz.requireApiRole.mockResolvedValue({ response: forbidden() });

    const response = await cancelPatch(cancelRequest(), cancelContext);

    expect(response.status).toBe(403);
    expect(membership.cancelMemberSubscription).not.toHaveBeenCalled();
  });

  it("treats a suspended member as unauthenticated (401)", async () => {
    authz.requireApiRole.mockResolvedValue({ response: unauthorized() });

    const response = await cancelPatch(cancelRequest(), cancelContext);

    expect(response.status).toBe(401);
    expect(membership.cancelMemberSubscription).not.toHaveBeenCalled();
  });

  it("rejects an untrusted origin before the rate limiter", async () => {
    authz.hasTrustedMutationOrigin.mockReturnValue(false);

    const response = await cancelPatch(cancelRequest(), cancelContext);

    expect(response.status).toBe(403);
    expect(limiter.checkSharedRateLimit).not.toHaveBeenCalled();
    expect(membership.cancelMemberSubscription).not.toHaveBeenCalled();
  });

  it("returns 429 with Retry-After when rate limited", async () => {
    limiter.checkSharedRateLimit.mockResolvedValue({ allowed: false, retryAfterSeconds: 12 });

    const response = await cancelPatch(cancelRequest(), cancelContext);

    expect(response.status).toBe(429);
    expect(response.headers.get("retry-after")).toBe("12");
    expect(membership.cancelMemberSubscription).not.toHaveBeenCalled();
  });

  it("cancels for an authenticated member within limits", async () => {
    membership.cancelMemberSubscription.mockResolvedValue(undefined);

    const response = await cancelPatch(cancelRequest(), cancelContext);

    expect(response.status).toBe(200);
    expect(membership.cancelMemberSubscription).toHaveBeenCalledTimes(1);
  });
});
