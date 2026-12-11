/**
 * Better Auth answers a refused request with both a `code` and a readable
 * message, but the message is the library's prose and a request that never
 * reaches an endpoint (a proxy failure, a malformed body) has no code at all.
 * Screens are chosen from the code so wording changes upstream cannot quietly
 * redirect a user to the wrong state, with the message kept as a fallback.
 */
export type AuthErrorCode =
  | "EMAIL_NOT_VERIFIED"
  | "TOKEN_EXPIRED"
  | "INVALID_TOKEN"
  | "TOKEN_ALREADY_USED"
  | "USER_NOT_FOUND"
  | "INVALID_CODE"
  | "OTP_HAS_EXPIRED"
  | "TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE"
  | "INVALID_TWO_FACTOR_COOKIE"
  | "OTP_NOT_CONFIGURED"
  | "MFA_METHOD_NOT_ALLOWED"
  | "RATE_LIMITED"
  | "INVALID_PASSWORD"
  | "PASSWORD_TOO_LONG"
  | "TOTP_ALREADY_ENABLED"
  | "TOTP_NOT_CONFIGURED"
  | "TOTP_NOT_ENABLED"
  | "TWO_FACTOR_NOT_ENABLED"
  | "INVALID_BACKUP_CODE"
  | "BACKUP_CODES_NOT_ENABLED"
  | "ACCOUNT_TEMPORARILY_LOCKED"
  | "NO_PASSWORD_CREDENTIAL";

const MESSAGE_TO_CODE: ReadonlyArray<readonly [string, AuthErrorCode]> = [
  ["email not verified", "EMAIL_NOT_VERIFIED"],
  ["token expired", "TOKEN_EXPIRED"],
  ["invalid token", "INVALID_TOKEN"],
  ["already been used", "TOKEN_ALREADY_USED"],
  ["user not found", "USER_NOT_FOUND"],
  ["otp has expired", "OTP_HAS_EXPIRED"],
  ["invalid code", "INVALID_CODE"],
  ["invalid backup code", "INVALID_BACKUP_CODE"],
  ["backup codes aren't enabled", "BACKUP_CODES_NOT_ENABLED"],
  ["two factor isn't enabled", "TWO_FACTOR_NOT_ENABLED"],
  ["two factor cookie", "INVALID_TWO_FACTOR_COOKIE"],
  // "totp is not available" contains "otp is not available", so the authenticator
  // needles have to be tried before the emailed-code ones or a TOTP refusal is
  // reported as an email one.
  ["totp is not available", "TOTP_NOT_CONFIGURED"],
  ["totp isn't configured", "TOTP_NOT_CONFIGURED"],
  ["totp is not enabled", "TOTP_NOT_ENABLED"],
  ["totp is already enabled", "TOTP_ALREADY_ENABLED"],
  ["otp is not available", "OTP_NOT_CONFIGURED"],
  ["otp isn't configured", "OTP_NOT_CONFIGURED"],
  ["password is too long", "PASSWORD_TOO_LONG"],
  ["no password", "NO_PASSWORD_CREDENTIAL"],
  ["invalid password", "INVALID_PASSWORD"],
  ["temporarily locked", "ACCOUNT_TEMPORARILY_LOCKED"],
  ["authenticator app", "MFA_METHOD_NOT_ALLOWED"],
  // Listed before the generic phrase it contains, so a throttled refusal is not
  // mistaken for a spent code.
  ["too many attempts. please try again later", "RATE_LIMITED"],
  ["too many attempts", "TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE"],
];

const KNOWN_CODES: readonly AuthErrorCode[] = MESSAGE_TO_CODE.map(([, value]) => value);

/**
 * A throttled refusal says how long the wait is, and a screen that counts down
 * from its own guess would invite retries the server has already refused. The
 * client library copies the JSON body onto the error object rather than nesting
 * it, so both shapes are read here and only a usable positive window survives.
 */
export function resolveRetryAfterSeconds(error: unknown): number | null {
  if (!error || typeof error !== "object") return null;
  const candidate = error as { retryAfterSeconds?: unknown; body?: unknown };
  const body =
    candidate.body && typeof candidate.body === "object"
      ? (candidate.body as { retryAfterSeconds?: unknown })
      : null;
  const value =
    typeof candidate.retryAfterSeconds === "number"
      ? candidate.retryAfterSeconds
      : typeof body?.retryAfterSeconds === "number"
        ? body.retryAfterSeconds
        : null;
  if (value === null || !Number.isFinite(value) || value < 1) return null;
  return Math.ceil(value);
}

/** Only codes the screens understand are returned; anything else is null. */
export function resolveAuthErrorCode(error: unknown): AuthErrorCode | null {
  if (!error || typeof error !== "object") return null;
  const candidate = error as { code?: unknown; message?: unknown; body?: unknown };
  const body =
    candidate.body && typeof candidate.body === "object"
      ? (candidate.body as { code?: unknown; message?: unknown })
      : null;
  const code =
    typeof candidate.code === "string" && candidate.code
      ? candidate.code
      : typeof body?.code === "string" && body.code
        ? body.code
        : null;
  if (code) {
    const normalized = code.toUpperCase();
    if ((KNOWN_CODES as readonly string[]).includes(normalized)) {
      return normalized as AuthErrorCode;
    }
  }
  // An unrecognised code still carries a message, and a request that never
  // reached an endpoint carries nothing else.
  const message =
    typeof candidate.message === "string"
      ? candidate.message
      : typeof body?.message === "string"
        ? body.message
        : "";
  const normalizedMessage = message.trim().toLowerCase();
  if (!normalizedMessage) return null;
  const match = MESSAGE_TO_CODE.find(([needle]) => normalizedMessage.includes(needle));
  return match ? match[1] : null;
}
