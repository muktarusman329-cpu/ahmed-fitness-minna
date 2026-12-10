import { describe, expect, it } from "vitest";
import { resolveAuthErrorCode, resolveRetryAfterSeconds } from "@/lib/auth-error";

describe("authentication error codes", () => {
  it("trusts the code the library attaches to a refusal", () => {
    expect(resolveAuthErrorCode({ code: "EMAIL_NOT_VERIFIED" })).toBe("EMAIL_NOT_VERIFIED");
    expect(resolveAuthErrorCode({ code: "TOKEN_EXPIRED" })).toBe("TOKEN_EXPIRED");
    expect(
      resolveAuthErrorCode({ code: "TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE" }),
    ).toBe("TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE");
    expect(resolveAuthErrorCode({ code: "rate_limited" })).toBe("RATE_LIMITED");
  });

  it("reads a code nested in the response body", () => {
    expect(
      resolveAuthErrorCode({ body: { code: "INVALID_TWO_FACTOR_COOKIE" } }),
    ).toBe("INVALID_TWO_FACTOR_COOKIE");
  });

  it("prefers the code over a message that says something else", () => {
    expect(
      resolveAuthErrorCode({
        code: "OTP_HAS_EXPIRED",
        message: "Too many attempts. Please try again later.",
      }),
    ).toBe("OTP_HAS_EXPIRED");
  });

  it("falls back to the message when no usable code arrives", () => {
    expect(resolveAuthErrorCode({ message: "Email not verified" })).toBe("EMAIL_NOT_VERIFIED");
    expect(resolveAuthErrorCode({ message: "  OTP HAS EXPIRED  " })).toBe("OTP_HAS_EXPIRED");
    expect(
      resolveAuthErrorCode({ message: "Too many attempts. Please try again later." }),
    ).toBe("RATE_LIMITED");
    expect(resolveAuthErrorCode({ message: "Too many attempts with this code." })).toBe(
      "TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE",
    );
  });

  it("ignores codes from another layer", () => {
    expect(resolveAuthErrorCode({ code: "INTERNAL_SERVER_ERROR" })).toBeNull();
    expect(resolveAuthErrorCode({ code: "BAD_REQUEST", message: "No help here." })).toBeNull();
  });

  it("survives junk input", () => {
    expect(resolveAuthErrorCode(null)).toBeNull();
    expect(resolveAuthErrorCode(undefined)).toBeNull();
    expect(resolveAuthErrorCode("TOKEN_EXPIRED")).toBeNull();
    expect(resolveAuthErrorCode(429)).toBeNull();
    expect(resolveAuthErrorCode({ message: "" })).toBeNull();
    expect(resolveAuthErrorCode({ body: "not an object" })).toBeNull();
  });
});

describe("throttle windows", () => {
  it("reads the window the client library copies onto the error itself", () => {
    // The fetch layer spreads the parsed refusal body across the error object,
    // so a screen that only looked under `body` would never show the wait the
    // server actually enforces.
    expect(
      resolveRetryAfterSeconds({
        code: "RATE_LIMITED",
        message: "Too many attempts. Please try again later.",
        retryAfterSeconds: 90,
        status: 429,
      }),
    ).toBe(90);
  });

  it("reads a window that stays nested in the response body", () => {
    expect(resolveRetryAfterSeconds({ body: { retryAfterSeconds: 45 } })).toBe(45);
  });

  it("rounds a fractional window up so a wait is never understated", () => {
    expect(resolveRetryAfterSeconds({ retryAfterSeconds: 12.4 })).toBe(13);
  });

  it("rejects a window it cannot honour", () => {
    expect(resolveRetryAfterSeconds({ retryAfterSeconds: 0 })).toBeNull();
    expect(resolveRetryAfterSeconds({ retryAfterSeconds: -5 })).toBeNull();
    expect(resolveRetryAfterSeconds({ retryAfterSeconds: Number.NaN })).toBeNull();
    expect(resolveRetryAfterSeconds({ retryAfterSeconds: Number.POSITIVE_INFINITY })).toBeNull();
    expect(resolveRetryAfterSeconds({ retryAfterSeconds: "90" })).toBeNull();
    expect(resolveRetryAfterSeconds({})).toBeNull();
    expect(resolveRetryAfterSeconds(null)).toBeNull();
    expect(resolveRetryAfterSeconds("too many attempts")).toBeNull();
  });
});
