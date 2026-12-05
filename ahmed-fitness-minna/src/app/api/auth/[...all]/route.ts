import { NextResponse } from "next/server";
import { toNextJsHandler } from "better-auth/next-js";
import { getAuth } from "@/lib/auth";
import { getClientIp } from "@/lib/proxy-config";
import { readJsonBodyWithLimit } from "@/lib/request-body";
import {
  getLoginRetryAfterSeconds,
  normalizeLoginIdentifier,
  recordLoginFailure,
  recordLoginSuccess,
} from "@/server/login-throttle";
import {
  createRequestId,
  hashAuditIdentifier,
  recordSecurityAudit,
} from "@/server/security-audit";
import { checkSharedRateLimit } from "@/server/shared-rate-limit";
import type { AuditAction } from "@/server/identity";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const AUTH_BODY_LIMIT = 16 * 1024;
const LOGIN_IP_LIMIT = 20;
const LOGIN_IP_WINDOW_MS = 10 * 60 * 1000;
const SIGNUP_IP_LIMIT = 10;
const SIGNUP_GLOBAL_LIMIT = 100;
const SIGNUP_WINDOW_MS = 60 * 60 * 1000;
const RESET_EMAIL_LIMIT = 5;
const RESET_IP_LIMIT = 20;
const RESET_GLOBAL_LIMIT = 100;
const RESET_WINDOW_MS = 60 * 60 * 1000;
const RESET_COMPLETE_IP_LIMIT = 20;
const RESET_COMPLETE_GLOBAL_LIMIT = 100;
const RESET_COMPLETE_WINDOW_MS = 15 * 60 * 1000;
const MFA_IP_LIMIT = 60;
const MFA_GLOBAL_LIMIT = 200;
const MFA_WINDOW_MS = 10 * 60 * 1000;

type LimitResult =
  | { kind: "ok" }
  | { kind: "blocked"; retryAfterSeconds: number }
  | { kind: "unavailable" };

async function consume(
  scope: string,
  subject: string,
  limit: number,
  windowMs: number,
): Promise<LimitResult> {
  try {
    const result = await checkSharedRateLimit(scope, subject, limit, windowMs);
    return result.allowed
      ? { kind: "ok" }
      : { kind: "blocked", retryAfterSeconds: result.retryAfterSeconds };
  } catch (error) {
    console.error(
      "Auth rate-limit store unavailable:",
      error instanceof Error ? error.name : "UnknownError",
    );
    return { kind: "unavailable" };
  }
}

function operationFromRequest(request: Request): string {
  const pathname = new URL(request.url).pathname;
  const marker = "/api/auth/";
  const index = pathname.indexOf(marker);
  return index === -1 ? "" : pathname.slice(index + marker.length).replace(/\/+$/, "");
}

type AuthPayload = {
  payload: Record<string, unknown> | null;
  tooLarge: boolean;
};

async function readPayload(request: Request): Promise<AuthPayload> {
  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().includes("application/json")) {
    return { payload: null, tooLarge: false };
  }

  const result = await readJsonBodyWithLimit(request.clone(), AUTH_BODY_LIMIT);
  if (!result.ok) {
    return { payload: null, tooLarge: result.reason === "too_large" };
  }
  if (typeof result.value !== "object" || result.value === null || Array.isArray(result.value)) {
    return { payload: null, tooLarge: false };
  }
  return { payload: result.value as Record<string, unknown>, tooLarge: false };
}

function payloadEmail(payload: Record<string, unknown> | null): string | null {
  if (!payload || typeof payload.email !== "string") return null;
  const email = normalizeLoginIdentifier(payload.email);
  return email.length > 0 && email.length <= 254 ? email : null;
}

async function responseJson(response: Response): Promise<Record<string, unknown> | null> {
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().includes("application/json")) return null;
  try {
    const body = (await response.clone().json()) as unknown;
    if (typeof body !== "object" || body === null || Array.isArray(body)) return null;
    return body as Record<string, unknown>;
  } catch {
    return null;
  }
}

function responseUserId(body: Record<string, unknown> | null): string | null {
  if (!body || typeof body.user !== "object" || body.user === null) return null;
  const id = (body.user as { id?: unknown }).id;
  return typeof id === "string" ? id : null;
}

function responseErrorCode(body: Record<string, unknown> | null): string | null {
  if (!body || typeof body.code !== "string") return null;
  return body.code;
}

function requestAddress(request: Request): string {
  return getClientIp(request.headers);
}

function withRequestId(response: Response, requestId: string): Response {
  try {
    response.headers.set("x-request-id", requestId);
  } catch {
    // Response headers can be immutable depending on the runtime; the audit
    // record still carries the request id.
  }
  return response;
}

function throttledResponse(retryAfterSeconds: number): NextResponse {
  return NextResponse.json(
    { message: "Too many attempts. Please try again later." },
    {
      status: 429,
      headers: {
        "Retry-After": String(Math.max(1, retryAfterSeconds)),
        "Cache-Control": "no-store",
      },
    },
  );
}

function unavailableResponse(): NextResponse {
  return NextResponse.json(
    { message: "Sign-in is temporarily unavailable. Please try again later." },
    { status: 503, headers: { "Cache-Control": "no-store" } },
  );
}

async function audit(
  action: AuditAction,
  outcome: "success" | "failure" | "blocked",
  request: Request,
  requestId: string,
  details: {
    actorUserId?: string | null;
    targetUserId?: string;
    identifierHash?: string;
  } = {},
): Promise<void> {
  await recordSecurityAudit({
    action,
    outcome,
    requestId,
    headers: request.headers,
    ...details,
  });
}

function resetAuditAction(operation: string, success: boolean): AuditAction {
  return success ? "auth.password-reset.completed" : "auth.password-reset.failed";
}

async function handleSignIn(
  operationRequest: Request,
  payload: Record<string, unknown> | null,
  requestId: string,
): Promise<Response> {
  const email = payloadEmail(payload);
  const identifierHash = email ? hashAuditIdentifier(email) : undefined;

  if (email) {
    try {
      const retryAfterSeconds = await getLoginRetryAfterSeconds(email);
      if (retryAfterSeconds > 0) {
        await audit("auth.login.rate_limited", "blocked", operationRequest, requestId, {
          identifierHash,
        });
        return throttledResponse(retryAfterSeconds);
      }
    } catch (error) {
      console.error(
        "Login throttle lookup failed:",
        error instanceof Error ? error.name : "UnknownError",
      );
      return unavailableResponse();
    }
  }

  const address = requestAddress(operationRequest);
  if (address !== "unattributed") {
    const limit = await consume(
      "auth-login-ip",
      address,
      LOGIN_IP_LIMIT,
      LOGIN_IP_WINDOW_MS,
    );
    if (limit.kind === "blocked") {
      await audit("auth.login.rate_limited", "blocked", operationRequest, requestId, {
        identifierHash,
      });
      return throttledResponse(limit.retryAfterSeconds);
    }
    if (limit.kind === "unavailable") return unavailableResponse();
  }

  const response = await toNextJsHandler(getAuth()).POST(operationRequest);
  const body = await responseJson(response);
  const actorUserId = responseUserId(body);

  if (email && response.ok) {
    try {
      await recordLoginSuccess(email);
    } catch (error) {
      console.error(
        "Login throttle reset failed:",
        error instanceof Error ? error.name : "UnknownError",
      );
    }
  } else if (
    email &&
    !response.ok &&
    [400, 401, 403].includes(response.status) &&
    responseErrorCode(body) !== "EMAIL_NOT_VERIFIED"
  ) {
    try {
      await recordLoginFailure(email);
    } catch (error) {
      console.error(
        "Login failure recording failed:",
        error instanceof Error ? error.name : "UnknownError",
      );
    }
  }

  const rateLimited = response.status === 429;
  await audit(
    response.ok
      ? "auth.login.succeeded"
      : rateLimited
        ? "auth.login.rate_limited"
        : "auth.login.failed",
    response.ok ? "success" : rateLimited ? "blocked" : "failure",
    operationRequest,
    requestId,
    { actorUserId, identifierHash },
  );
  return withRequestId(response, requestId);
}

async function handleSignUp(
  operationRequest: Request,
  payload: Record<string, unknown> | null,
  requestId: string,
): Promise<Response> {
  const email = payloadEmail(payload);
  const identifierHash = email ? hashAuditIdentifier(email) : undefined;
  const address = requestAddress(operationRequest);
  const attributed = address !== "unattributed";
  const limit = await consume(
    attributed ? "auth-signup-ip" : "auth-signup-global",
    attributed ? address : "global",
    attributed ? SIGNUP_IP_LIMIT : SIGNUP_GLOBAL_LIMIT,
    SIGNUP_WINDOW_MS,
  );
  if (limit.kind === "blocked") {
    await audit("auth.signup.rate_limited", "blocked", operationRequest, requestId, {
      identifierHash,
    });
    return throttledResponse(limit.retryAfterSeconds);
  }
  if (limit.kind === "unavailable") return unavailableResponse();

  const response = await toNextJsHandler(getAuth()).POST(operationRequest);
  const body = await responseJson(response);
  await audit(
    response.ok ? "auth.signup.succeeded" : "auth.signup.failed",
    response.ok ? "success" : "failure",
    operationRequest,
    requestId,
    { actorUserId: responseUserId(body), identifierHash },
  );
  return withRequestId(response, requestId);
}

async function handleResetRequest(
  operationRequest: Request,
  payload: Record<string, unknown> | null,
  requestId: string,
): Promise<Response> {
  const email = payloadEmail(payload);
  const identifierHash = email ? hashAuditIdentifier(email) : undefined;
  const address = requestAddress(operationRequest);
  const attributed = address !== "unattributed";

  if (email) {
    const emailLimit = await consume(
      "auth-reset-email",
      email,
      RESET_EMAIL_LIMIT,
      RESET_WINDOW_MS,
    );
    if (emailLimit.kind === "blocked") {
      await audit("auth.request.rate_limited", "blocked", operationRequest, requestId, {
        identifierHash,
      });
      return throttledResponse(emailLimit.retryAfterSeconds);
    }
    if (emailLimit.kind === "unavailable") return unavailableResponse();
  }

  const ipLimit = await consume(
    attributed ? "auth-reset-ip" : "auth-reset-global",
    attributed ? address : "global",
    attributed ? RESET_IP_LIMIT : RESET_GLOBAL_LIMIT,
    RESET_WINDOW_MS,
  );
  if (ipLimit.kind === "blocked") {
    await audit("auth.request.rate_limited", "blocked", operationRequest, requestId, {
      identifierHash,
    });
    return throttledResponse(ipLimit.retryAfterSeconds);
  }
  if (ipLimit.kind === "unavailable") return unavailableResponse();

  const response = await toNextJsHandler(getAuth()).POST(operationRequest);
  await audit(
    response.ok ? "auth.password-reset.requested" : "auth.password-reset.failed",
    response.ok ? "success" : "failure",
    operationRequest,
    requestId,
    { identifierHash },
  );
  return withRequestId(response, requestId);
}

async function handleResetComplete(
  operationRequest: Request,
  requestId: string,
): Promise<Response> {
  const address = requestAddress(operationRequest);
  const attributed = address !== "unattributed";
  const limit = await consume(
    attributed ? "auth-reset-complete-ip" : "auth-reset-complete-global",
    attributed ? address : "global",
    attributed ? RESET_COMPLETE_IP_LIMIT : RESET_COMPLETE_GLOBAL_LIMIT,
    RESET_COMPLETE_WINDOW_MS,
  );
  if (limit.kind === "blocked") {
    await audit("auth.request.rate_limited", "blocked", operationRequest, requestId);
    return throttledResponse(limit.retryAfterSeconds);
  }
  if (limit.kind === "unavailable") return unavailableResponse();

  const response = await toNextJsHandler(getAuth()).POST(operationRequest);
  await audit(resetAuditAction("reset-password", response.ok), response.ok ? "success" : "failure", operationRequest, requestId);
  return withRequestId(response, requestId);
}

async function handlePasswordChange(
  operationRequest: Request,
  requestId: string,
): Promise<Response> {
  const address = requestAddress(operationRequest);
  const attributed = address !== "unattributed";
  const limit = await consume(
    attributed ? "auth-password-change-ip" : "auth-password-change-global",
    attributed ? address : "global",
    attributed ? 10 : 100,
    15 * 60 * 1000,
  );
  if (limit.kind === "blocked") {
    await audit("auth.request.rate_limited", "blocked", operationRequest, requestId);
    return throttledResponse(limit.retryAfterSeconds);
  }
  if (limit.kind === "unavailable") return unavailableResponse();

  const response = await toNextJsHandler(getAuth()).POST(operationRequest);
  await audit(
    response.ok ? "auth.password.changed" : "auth.password.change.failed",
    response.ok ? "success" : "failure",
    operationRequest,
    requestId,
  );
  return withRequestId(response, requestId);
}

async function handleMfa(
  operation: string,
  operationRequest: Request,
  requestId: string,
): Promise<Response> {
  const address = requestAddress(operationRequest);
  const attributed = address !== "unattributed";
  const limit = await consume(
    attributed ? "auth-mfa-ip" : "auth-mfa-global",
    attributed ? address : "global",
    attributed ? MFA_IP_LIMIT : MFA_GLOBAL_LIMIT,
    MFA_WINDOW_MS,
  );
  if (limit.kind === "blocked") {
    await audit("auth.request.rate_limited", "blocked", operationRequest, requestId);
    return throttledResponse(limit.retryAfterSeconds);
  }
  if (limit.kind === "unavailable") return unavailableResponse();

  const response = await toNextJsHandler(getAuth()).POST(operationRequest);
  const success = response.ok;
  const action: AuditAction = success
    ? operation.endsWith("/enable")
      ? "auth.mfa.enrolled"
      : operation.endsWith("/disable")
        ? "auth.mfa.disabled"
        : "auth.mfa.verified"
    : "auth.mfa.failed";
  await audit(action, success ? "success" : "failure", operationRequest, requestId);
  return withRequestId(response, requestId);
}

export async function GET(request: Request) {
  return toNextJsHandler(getAuth()).GET(request);
}

export async function POST(request: Request) {
  const requestId = createRequestId();
  const operation = operationFromRequest(request);
  const { payload, tooLarge } = await readPayload(request);
  if (tooLarge) {
    return NextResponse.json(
      { message: "The request is too large." },
      { status: 413, headers: { "Cache-Control": "no-store" } },
    );
  }

  if (operation === "sign-in/email") {
    return handleSignIn(request, payload, requestId);
  }
  if (operation === "sign-up/email") {
    return handleSignUp(request, payload, requestId);
  }
  if (operation === "request-password-reset") {
    return handleResetRequest(request, payload, requestId);
  }
  if (operation === "reset-password") {
    return handleResetComplete(request, requestId);
  }
  if (operation === "change-password") {
    return handlePasswordChange(request, requestId);
  }
  if (operation.startsWith("two-factor/")) {
    return handleMfa(operation, request, requestId);
  }

  const response = await toNextJsHandler(getAuth()).POST(request);
  return withRequestId(response, requestId);
}
