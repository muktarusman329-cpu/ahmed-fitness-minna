import { NextResponse } from "next/server";
import { toNextJsHandler } from "better-auth/next-js";
import { getAuth } from "@/lib/auth";
import {
  EMAIL_OTP_MAX_SENDS_PER_CHALLENGE,
  EMAIL_OTP_RESEND_COOLDOWN_SECONDS,
} from "@/lib/auth-config";
import { isAuthEmailConfigured } from "@/lib/auth-email";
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
import {
  getRoleAssignment,
  hasPasswordCredential,
  type AuditAction,
  type AuthRole,
} from "@/server/identity";
import {
  canUseEmailOtp,
  resolveTwoFactorChallengeUserId,
} from "@/server/two-factor-policy";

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
const VERIFY_LINK_IP_LIMIT = 30;
const VERIFY_LINK_WINDOW_MS = 10 * 60 * 1000;
const SEND_LINK_EMAIL_LIMIT = 5;
const SEND_LINK_IP_LIMIT = 20;
const SEND_LINK_GLOBAL_LIMIT = 200;
const SEND_LINK_WINDOW_MS = 60 * 60 * 1000;
const OTP_SEND_IP_LIMIT = 20;
const OTP_VERIFY_IP_LIMIT = 30;
const OTP_VERIFY_ACCOUNT_LIMIT = 10;
const OTP_WINDOW_MS = 10 * 60 * 1000;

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
  const seconds = Math.max(1, retryAfterSeconds);
  return NextResponse.json(
    {
      code: "RATE_LIMITED",
      message: "Too many attempts. Please try again later.",
      // The email-code screen counts down from this so a pressed resend button
      // never shows a shorter wait than the server will actually enforce.
      retryAfterSeconds: seconds,
    },
    {
      status: 429,
      headers: {
        "Retry-After": String(seconds),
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

function refusedResponse(status: number, code: string, message: string): NextResponse {
  return NextResponse.json(
    { code, message },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

/**
 * A pending sign-in has no session, so the account behind a two-factor request
 * comes from the session when one exists and from the signed challenge cookie
 * otherwise. A null result means nothing trustworthy identified the caller, and
 * Better Auth's own rejection applies. A resolved account with no readable role
 * is refused rather than guessed at: an email code is the weaker factor.
 */
async function secondFactorSubject(
  operationRequest: Request,
): Promise<{ userId: string; role: AuthRole | null } | null> {
  const session = await getAuth()
    .api.getSession({ headers: operationRequest.headers })
    .catch((error: unknown) => {
      console.error(
        "Two-factor session lookup failed:",
        error instanceof Error ? error.name : "UnknownError",
      );
      return null;
    });
  const userId =
    session?.user.id ??
    (await resolveTwoFactorChallengeUserId(operationRequest.headers).catch(
      (error: unknown) => {
        console.error(
          "Two-factor challenge lookup failed:",
          error instanceof Error ? error.name : "UnknownError",
        );
        return null;
      },
    ));
  if (!userId) return null;
  const assignment = await getRoleAssignment(userId).catch((error: unknown) => {
    console.error(
      "Two-factor role lookup failed:",
      error instanceof Error ? error.name : "UnknownError",
    );
    return null;
  });
  return { userId, role: assignment?.role ?? null };
}

async function handleTwoFactorEnable(
  operationRequest: Request,
  payload: Record<string, unknown> | null,
  requestId: string,
): Promise<Response> {
  const subject = await secondFactorSubject(operationRequest);
  if (subject && !(await hasPasswordCredential(subject.userId).catch(() => true))) {
    await audit("auth.mfa.failed", "failure", operationRequest, requestId, {
      actorUserId: subject.userId,
    });
    return refusedResponse(
      409,
      "NO_PASSWORD_CREDENTIAL",
      "This account has no password to confirm because it signs in another way. Set a password first, then enable two-step sign-in.",
    );
  }
  if (payload?.method === "otp") {
    if (!isAuthEmailConfigured()) {
      await audit("auth.otp.blocked", "blocked", operationRequest, requestId);
      return refusedResponse(
        503,
        "OTP_NOT_CONFIGURED",
        "Email sign-in codes are unavailable right now. Use an authenticator app instead.",
      );
    }
    if (subject && !canUseEmailOtp(subject.role)) {
      await audit("auth.otp.blocked", "blocked", operationRequest, requestId, {
        actorUserId: subject.userId,
      });
      return refusedResponse(
        403,
        "MFA_METHOD_NOT_ALLOWED",
        "This account must use an authenticator app as its second factor.",
      );
    }
  }
  return handleMfa("two-factor/enable", operationRequest, requestId);
}

async function handleEmailOtpSend(
  operationRequest: Request,
  requestId: string,
): Promise<Response> {
  if (!isAuthEmailConfigured()) {
    await audit("auth.otp.blocked", "blocked", operationRequest, requestId);
    return refusedResponse(
      503,
      "OTP_NOT_CONFIGURED",
      "Email sign-in codes are unavailable right now. Use an authenticator app instead.",
    );
  }

  const subject = await secondFactorSubject(operationRequest);
  if (subject && !canUseEmailOtp(subject.role)) {
    await audit("auth.otp.blocked", "blocked", operationRequest, requestId, {
      actorUserId: subject.userId,
    });
    return refusedResponse(
      403,
      "MFA_METHOD_NOT_ALLOWED",
      "This account must use an authenticator app as its second factor.",
    );
  }

  const address = requestAddress(operationRequest);
  if (address !== "unattributed") {
    const ipLimit = await consume(
      "auth-otp-send-ip",
      address,
      OTP_SEND_IP_LIMIT,
      OTP_WINDOW_MS,
    );
    if (ipLimit.kind === "blocked") {
      await audit("auth.otp.rate_limited", "blocked", operationRequest, requestId, {
        actorUserId: subject?.userId ?? null,
      });
      return throttledResponse(ipLimit.retryAfterSeconds);
    }
    if (ipLimit.kind === "unavailable") return unavailableResponse();
  }

  // The cooldown is checked before the delivery budget so a held-down resend
  // button cannot spend the challenge's whole allowance.
  if (subject) {
    const cooldown = await consume(
      "auth-otp-send-cooldown",
      subject.userId,
      1,
      EMAIL_OTP_RESEND_COOLDOWN_SECONDS * 1000,
    );
    if (cooldown.kind === "blocked") {
      await audit("auth.otp.rate_limited", "blocked", operationRequest, requestId, {
        actorUserId: subject.userId,
      });
      return throttledResponse(Math.max(cooldown.retryAfterSeconds, 1));
    }
    if (cooldown.kind === "unavailable") return unavailableResponse();

    const budget = await consume(
      "auth-otp-send-budget",
      subject.userId,
      EMAIL_OTP_MAX_SENDS_PER_CHALLENGE,
      OTP_WINDOW_MS,
    );
    if (budget.kind === "blocked") {
      await audit("auth.otp.rate_limited", "blocked", operationRequest, requestId, {
        actorUserId: subject.userId,
      });
      return throttledResponse(budget.retryAfterSeconds);
    }
    if (budget.kind === "unavailable") return unavailableResponse();
  }

  const response = await toNextJsHandler(getAuth()).POST(operationRequest);
  await audit(
    response.ok ? "auth.otp.sent" : "auth.otp.failed",
    response.ok ? "success" : "failure",
    operationRequest,
    requestId,
    { actorUserId: subject?.userId ?? null },
  );
  return withRequestId(response, requestId);
}

async function handleEmailOtpVerify(
  operationRequest: Request,
  requestId: string,
): Promise<Response> {
  const subject = await secondFactorSubject(operationRequest);
  if (subject && !canUseEmailOtp(subject.role)) {
    await audit("auth.otp.blocked", "blocked", operationRequest, requestId, {
      actorUserId: subject.userId,
    });
    return refusedResponse(
      403,
      "MFA_METHOD_NOT_ALLOWED",
      "This account must use an authenticator app as its second factor.",
    );
  }

  const address = requestAddress(operationRequest);
  if (address !== "unattributed") {
    const ipLimit = await consume(
      "auth-otp-verify-ip",
      address,
      OTP_VERIFY_IP_LIMIT,
      OTP_WINDOW_MS,
    );
    if (ipLimit.kind === "blocked") {
      await audit("auth.otp.rate_limited", "blocked", operationRequest, requestId, {
        actorUserId: subject?.userId ?? null,
      });
      return throttledResponse(ipLimit.retryAfterSeconds);
    }
    if (ipLimit.kind === "unavailable") return unavailableResponse();
  }

  if (subject) {
    const accountLimit = await consume(
      "auth-otp-verify-account",
      subject.userId,
      OTP_VERIFY_ACCOUNT_LIMIT,
      OTP_WINDOW_MS,
    );
    if (accountLimit.kind === "blocked") {
      await audit("auth.otp.rate_limited", "blocked", operationRequest, requestId, {
        actorUserId: subject.userId,
      });
      return throttledResponse(accountLimit.retryAfterSeconds);
    }
    if (accountLimit.kind === "unavailable") return unavailableResponse();
  }

  const response = await toNextJsHandler(getAuth()).POST(operationRequest);
  await audit(
    response.ok ? "auth.otp.verified" : "auth.otp.failed",
    response.ok ? "success" : "failure",
    operationRequest,
    requestId,
    { actorUserId: subject?.userId ?? null },
  );
  return withRequestId(response, requestId);
}

async function handleVerificationLink(
  operationRequest: Request,
  requestId: string,
): Promise<Response> {
  const address = requestAddress(operationRequest);
  if (address !== "unattributed") {
    const limit = await consume(
      "auth-verify-link-get-ip",
      address,
      VERIFY_LINK_IP_LIMIT,
      VERIFY_LINK_WINDOW_MS,
    );
    if (limit.kind === "blocked") {
      await audit("auth.email-verification.rate_limited", "blocked", operationRequest, requestId);
      return throttledResponse(limit.retryAfterSeconds);
    }
    if (limit.kind === "unavailable") return unavailableResponse();
  }

  const response = await toNextJsHandler(getAuth()).GET(operationRequest);
  const body = await responseJson(response);
  if (responseErrorCode(body) === "TOKEN_ALREADY_USED") {
    await audit("auth.email-verification.link.reused", "blocked", operationRequest, requestId);
    return withRequestId(response, requestId);
  }
  // A `callbackURL` makes the endpoint answer with a redirect, and Better Auth
  // carries a failure in the redirect target instead of the status code.
  const location = response.headers.get("location") ?? "";
  const succeeded = response.ok || (response.status >= 300 && response.status < 400 && !location.includes("error="));
  await audit(
    succeeded ? "auth.email-verification.link.succeeded" : "auth.email-verification.link.failed",
    succeeded ? "success" : "failure",
    operationRequest,
    requestId,
  );
  return withRequestId(response, requestId);
}

async function handleSendVerificationEmail(
  operationRequest: Request,
  payload: Record<string, unknown> | null,
  requestId: string,
): Promise<Response> {
  const email = payloadEmail(payload);
  const identifierHash = email ? hashAuditIdentifier(email) : undefined;

  if (email) {
    const emailLimit = await consume(
      "auth-verify-link-email",
      email,
      SEND_LINK_EMAIL_LIMIT,
      SEND_LINK_WINDOW_MS,
    );
    if (emailLimit.kind === "blocked") {
      await audit("auth.email-verification.rate_limited", "blocked", operationRequest, requestId, {
        identifierHash,
      });
      return throttledResponse(emailLimit.retryAfterSeconds);
    }
    if (emailLimit.kind === "unavailable") return unavailableResponse();
  }

  const address = requestAddress(operationRequest);
  const attributed = address !== "unattributed";
  const ipLimit = await consume(
    attributed ? "auth-verify-link-ip" : "auth-verify-link-global",
    attributed ? address : "global",
    attributed ? SEND_LINK_IP_LIMIT : SEND_LINK_GLOBAL_LIMIT,
    SEND_LINK_WINDOW_MS,
  );
  if (ipLimit.kind === "blocked") {
    await audit("auth.email-verification.rate_limited", "blocked", operationRequest, requestId, {
      identifierHash,
    });
    return throttledResponse(ipLimit.retryAfterSeconds);
  }
  if (ipLimit.kind === "unavailable") return unavailableResponse();

  const response = await toNextJsHandler(getAuth()).POST(operationRequest);
  await audit(
    response.ok
      ? "auth.email-verification.link.requested"
      : "auth.email-verification.link.failed",
    response.ok ? "success" : "failure",
    operationRequest,
    requestId,
    { identifierHash },
  );
  return withRequestId(response, requestId);
}

export async function GET(request: Request) {
  const requestId = createRequestId();
  const operation = operationFromRequest(request);
  if (operation === "verify-email") {
    return handleVerificationLink(request, requestId);
  }
  return withRequestId(await toNextJsHandler(getAuth()).GET(request), requestId);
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
  if (operation === "send-verification-email") {
    return handleSendVerificationEmail(request, payload, requestId);
  }
  if (operation === "two-factor/send-otp") {
    return handleEmailOtpSend(request, requestId);
  }
  if (operation === "two-factor/verify-otp") {
    return handleEmailOtpVerify(request, requestId);
  }
  if (operation === "two-factor/enable") {
    return handleTwoFactorEnable(request, payload, requestId);
  }
  if (operation.startsWith("two-factor/")) {
    return handleMfa(operation, request, requestId);
  }

  const response = await toNextJsHandler(getAuth()).POST(request);
  return withRequestId(response, requestId);
}
