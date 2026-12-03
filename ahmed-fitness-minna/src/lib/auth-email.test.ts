import { afterEach, describe, expect, it } from "vitest";
import { isAuthEmailConfigured } from "@/lib/auth-email";

const smtpKeys = ["SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASSWORD", "SMTP_FROM"] as const;
const originalValues = Object.fromEntries(smtpKeys.map((key) => [key, process.env[key]]));

afterEach(() => {
  for (const key of smtpKeys) {
    const originalValue = originalValues[key];
    if (originalValue === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = originalValue;
    }
  }
});

describe("authentication email configuration", () => {
  it("reports unavailable when SMTP configuration is incomplete", () => {
    for (const key of smtpKeys) delete process.env[key];
    expect(isAuthEmailConfigured()).toBe(false);
  });

  it("reports available only when all valid SMTP settings are present", () => {
    process.env.SMTP_HOST = "smtp.example.test";
    process.env.SMTP_PORT = "587";
    process.env.SMTP_USER = "mailer";
    process.env.SMTP_PASSWORD = "not-a-real-secret";
    process.env.SMTP_FROM = "AHMED FITNESS <noreply@example.test>";
    expect(isAuthEmailConfigured()).toBe(true);

    process.env.SMTP_PORT = "70000";
    expect(isAuthEmailConfigured()).toBe(false);
  });
});
