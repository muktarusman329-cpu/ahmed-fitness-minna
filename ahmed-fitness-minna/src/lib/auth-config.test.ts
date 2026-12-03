import { afterEach, describe, expect, it, vi } from "vitest";
import { isEmailVerificationEnabled, isMfaEnforcementEnabled } from "@/lib/auth-config";

const originalEnv = {
  emailVerification: process.env.AUTH_EMAIL_VERIFICATION_ENABLED,
  mfaEnforcement: process.env.AUTH_MFA_ENFORCEMENT_ENABLED,
};

afterEach(() => {
  if (originalEnv.emailVerification === undefined) delete process.env.AUTH_EMAIL_VERIFICATION_ENABLED;
  else process.env.AUTH_EMAIL_VERIFICATION_ENABLED = originalEnv.emailVerification;

  if (originalEnv.mfaEnforcement === undefined) delete process.env.AUTH_MFA_ENFORCEMENT_ENABLED;
  else process.env.AUTH_MFA_ENFORCEMENT_ENABLED = originalEnv.mfaEnforcement;

  vi.unstubAllEnvs();
});

describe("email verification configuration", () => {
  it("is disabled unless explicitly enabled", () => {
    delete process.env.AUTH_EMAIL_VERIFICATION_ENABLED;
    expect(isEmailVerificationEnabled()).toBe(false);

    process.env.AUTH_EMAIL_VERIFICATION_ENABLED = "false";
    expect(isEmailVerificationEnabled()).toBe(false);
  });

  it("can be enabled through the central configuration option", () => {
    process.env.AUTH_EMAIL_VERIFICATION_ENABLED = "true";
    expect(isEmailVerificationEnabled()).toBe(true);
  });

  it("is always required in production", () => {
    vi.stubEnv("NODE_ENV", "production");
    process.env.AUTH_EMAIL_VERIFICATION_ENABLED = "false";
    expect(isEmailVerificationEnabled()).toBe(true);

    delete process.env.AUTH_EMAIL_VERIFICATION_ENABLED;
    expect(isEmailVerificationEnabled()).toBe(true);
  });

  it("disables MFA enforcement by default outside production", () => {
    vi.stubEnv("NODE_ENV", "development");
    delete process.env.AUTH_MFA_ENFORCEMENT_ENABLED;

    expect(isMfaEnforcementEnabled()).toBe(false);
  });

  it("allows MFA enforcement to be enabled during development", () => {
    vi.stubEnv("NODE_ENV", "development");
    process.env.AUTH_MFA_ENFORCEMENT_ENABLED = "true";

    expect(isMfaEnforcementEnabled()).toBe(true);
  });

  it("always enforces MFA in production", () => {
    vi.stubEnv("NODE_ENV", "production");
    process.env.AUTH_MFA_ENFORCEMENT_ENABLED = "false";

    expect(isMfaEnforcementEnabled()).toBe(true);
  });
});
