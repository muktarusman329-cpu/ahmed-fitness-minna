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

  it("separates a refused password from every other enrolment refusal", () => {
    // These are the codes the two-step sign-in screens answer. A refusal that
    // reads as a wrong password sends someone to change a working password, so
    // each reason has to be distinguishable from INVALID_PASSWORD.
    expect(resolveAuthErrorCode({ code: "INVALID_PASSWORD" })).toBe("INVALID_PASSWORD");
    expect(resolveAuthErrorCode({ code: "PASSWORD_TOO_LONG" })).toBe("PASSWORD_TOO_LONG");
    expect(resolveAuthErrorCode({ code: "TOTP_ALREADY_ENABLED" })).toBe("TOTP_ALREADY_ENABLED");
    expect(resolveAuthErrorCode({ code: "TOTP_NOT_CONFIGURED" })).toBe("TOTP_NOT_CONFIGURED");
    expect(resolveAuthErrorCode({ code: "TOTP_NOT_ENABLED" })).toBe("TOTP_NOT_ENABLED");
    expect(resolveAuthErrorCode({ code: "TWO_FACTOR_NOT_ENABLED" })).toBe("TWO_FACTOR_NOT_ENABLED");
    expect(resolveAuthErrorCode({ code: "INVALID_BACKUP_CODE" })).toBe("INVALID_BACKUP_CODE");
    expect(
      resolveAuthErrorCode({ code: "BACKUP_CODES_NOT_ENABLED" }),
    ).toBe("BACKUP_CODES_NOT_ENABLED");
    expect(
      resolveAuthErrorCode({ code: "ACCOUNT_TEMPORARILY_LOCKED" }),
    ).toBe("ACCOUNT_TEMPORARILY_LOCKED");
    expect(
      resolveAuthErrorCode({ code: "NO_PASSWORD_CREDENTIAL" }),
    ).toBe("NO_PASSWORD_CREDENTIAL");
  });

  it("names an enrolment refusal from its library sentence alone", () => {
    expect(resolveAuthErrorCode({ message: "Invalid password" })).toBe("INVALID_PASSWORD");
    expect(resolveAuthErrorCode({ message: "Password is too long" })).toBe("PASSWORD_TOO_LONG");
    expect(resolveAuthErrorCode({ message: "TOTP is already enabled" })).toBe(
      "TOTP_ALREADY_ENABLED",
    );
    expect(resolveAuthErrorCode({ message: "Two factor isn't enabled" })).toBe(
      "TWO_FACTOR_NOT_ENABLED",
    );
    expect(
      resolveAuthErrorCode({
        message: "Too many failed verification attempts. Your account is temporarily locked.",
      }),
    ).toBe("ACCOUNT_TEMPORARILY_LOCKED");
  });

  it("does not mistake one enrolment refusal for another that shares its wording", () => {
    // "Invalid backup code" and "Invalid code" both contain the shorter phrase, and
    // a locked account says "too many failed attempts" without being throttled.
    expect(resolveAuthErrorCode({ message: "Invalid backup code" })).toBe("INVALID_BACKUP_CODE");
    expect(resolveAuthErrorCode({ message: "Invalid code" })).toBe("INVALID_CODE");
    // "totp is not available" literally contains "otp is not available", so the
    // authenticator needles are matched first; reversing them reports an
    // authenticator refusal as an email one.
    expect(resolveAuthErrorCode({ message: "TOTP is not available" })).toBe("TOTP_NOT_CONFIGURED");
    expect(resolveAuthErrorCode({ message: "OTP is not available" })).toBe("OTP_NOT_CONFIGURED");
    expect(
      resolveAuthErrorCode({
        message: "Too many failed verification attempts. Your account is temporarily locked. Please try again later.",
      }),
    ).toBe("ACCOUNT_TEMPORARILY_LOCKED");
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
