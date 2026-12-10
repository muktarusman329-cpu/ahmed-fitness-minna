export type GoogleOAuthConfig = {
  clientId: string;
  clientSecret: string;
};

/**
 * A verification link stays usable for a day so a member who registers on one
 * device can open it on another, and it is single-use: `hooks.before` claims the
 * token the first time it is presented.
 */
export const EMAIL_VERIFICATION_TTL_SECONDS = 24 * 60 * 60;

/**
 * The browser pauses resend requests for this long. The server is the limit that
 * matters (five per hour per address) and answers a refused resend with its own
 * retry window, which the screen then counts down from.
 */
export const EMAIL_VERIFICATION_RESEND_COOLDOWN_SECONDS = 60;

/** Email codes live for five minutes, matching the countdown in the UI. */
export const EMAIL_OTP_LIFETIME_MINUTES = 5;
export const EMAIL_OTP_DIGITS = 6;
export const EMAIL_OTP_MAX_ATTEMPTS = 5;

/** Resend cooldown and per-challenge delivery budget for one 2FA challenge. */
export const EMAIL_OTP_RESEND_COOLDOWN_SECONDS = 30;
export const EMAIL_OTP_MAX_SENDS_PER_CHALLENGE = 4;

export function isEmailVerificationEnabled(): boolean {
  if (process.env.NODE_ENV === "production") return true;
  return process.env.AUTH_EMAIL_VERIFICATION_ENABLED === "true";
}

export function isMfaEnforcementEnabled(): boolean {
  if (process.env.NODE_ENV === "production") return true;
  return process.env.AUTH_MFA_ENFORCEMENT_ENABLED === "true";
}

/**
 * Google sign-in is enabled only when both credentials exist. A partially
 * configured provider stays off so a missing secret can never surface a broken
 * button or an authorization request that Google will reject.
 */
export function getGoogleOAuthConfig(): GoogleOAuthConfig | null {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) return null;
  return { clientId, clientSecret };
}

export function isGoogleAuthEnabled(): boolean {
  return getGoogleOAuthConfig() !== null;
}
