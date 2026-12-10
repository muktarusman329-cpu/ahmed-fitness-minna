import { describe, expect, it } from "vitest";
import {
  renderEmailOtpEmail,
  renderVerificationEmail,
  type EmailIdentity,
} from "@/lib/email-templates";

const identity: EmailIdentity = {
  appName: "LAMAR FITNESS",
  siteUrl: "https://gym.example.test",
};

function codeEmail(overrides: Partial<{ otp: string; lifetimeMinutes: number }> = {}) {
  return renderEmailOtpEmail(identity, {
    displayName: "Amina Yusuf",
    otp: overrides.otp ?? "491207",
    lifetimeMinutes: overrides.lifetimeMinutes ?? 5,
  });
}

describe("sign-in code email", () => {
  it("keeps the code out of the parts a lock screen previews", () => {
    const email = codeEmail();

    expect(email.subject).not.toMatch(/\d{4,}/);
    // The preview text is the first block of copy after the subject.
    expect(email.html.slice(0, email.html.indexOf("Enter this code"))).not.toContain("491207");
    expect(email.subject).toMatch(/sign-in code/i);
  });

  it("shows the code once, large enough to read, in both formats", () => {
    const email = codeEmail();

    expect(email.text).toContain("491207");
    expect(email.html).toContain("491207");
    expect(email.html.split("491207").length - 1).toBeLessThanOrEqual(2);
  });

  it("states the lifetime and the single use", () => {
    const email = codeEmail();

    expect(email.text).toMatch(/5 minutes/i);
    expect(email.text).toMatch(/works once/i);
    expect(email.html).toMatch(/expires in 5 minutes/i);
  });

  it("follows the expiry the configuration asks for", () => {
    expect(codeEmail({ lifetimeMinutes: 10 }).text).toMatch(/10 minutes/i);
  });

  it("warns that nobody at the gym will ask for the code", () => {
    const email = codeEmail();

    expect(email.text).toMatch(/never ask you for this code/i);
    expect(email.text).toMatch(/change it immediately/i);
  });

  it("escapes a display name that tries to be markup", () => {
    const email = renderEmailOtpEmail(identity, {
      displayName: "<script>Bad</script>",
      otp: "491207",
      lifetimeMinutes: 5,
    });

    expect(email.html).not.toContain("<script>Bad");
    expect(email.html).toContain("&lt;script&gt;Bad");
  });
});

describe("verification email", () => {
  it("tells the reader the link is single-use and lasts a day", () => {
    const email = renderVerificationEmail(identity, {
      displayName: "Amina Yusuf",
      url: "https://gym.example.test/verify-email?token=abc123",
    });

    expect(email.text).toMatch(/expires 24 hours/i);
    expect(email.text).toMatch(/works once/i);
    expect(email.html).toContain("https://gym.example.test/verify-email?token=abc123");
  });
});
