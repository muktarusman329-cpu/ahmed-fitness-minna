export function isEmailVerificationEnabled(): boolean {
  if (process.env.NODE_ENV === "production") return true;
  return process.env.AUTH_EMAIL_VERIFICATION_ENABLED === "true";
}

export function isMfaEnforcementEnabled(): boolean {
  if (process.env.NODE_ENV === "production") return true;
  return process.env.AUTH_MFA_ENFORCEMENT_ENABLED === "true";
}
