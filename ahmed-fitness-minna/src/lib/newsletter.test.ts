import { describe, expect, it } from "vitest";
import {
  NEWSLETTER_CONFIRM_TOKEN_PATTERN,
  createNewsletterConfirmationToken,
  createNewsletterUnsubscribeToken,
  hashNewsletterConfirmationToken,
  newsletterConfirmationPath,
  newsletterUnsubscribePath,
  verifyNewsletterUnsubscribeToken,
} from "./newsletter";

describe("newsletter confirmation tokens", () => {
  it("generates high-entropy 64-character hex tokens", () => {
    const first = createNewsletterConfirmationToken();
    const second = createNewsletterConfirmationToken();

    expect(first).toMatch(NEWSLETTER_CONFIRM_TOKEN_PATTERN);
    expect(second).toMatch(NEWSLETTER_CONFIRM_TOKEN_PATTERN);
    expect(first).not.toBe(second);
  });

  it("stores a stable, domain-separated HMAC rather than the raw token", () => {
    const token = "a".repeat(64);
    const hash = hashNewsletterConfirmationToken(token);

    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hash).not.toBe(token);
    expect(hash).toBe(hashNewsletterConfirmationToken(token));
    expect(hash).not.toBe(hashNewsletterConfirmationToken("b".repeat(64)));
  });

  it("builds a confirmation path containing only the token", () => {
    const token = "c".repeat(64);
    expect(newsletterConfirmationPath(token)).toBe(`/newsletter/confirm?token=${token}`);
  });
});

describe("newsletter unsubscribe tokens", () => {
  it("still verifies the existing email-based unsubscribe flow", () => {
    const token = createNewsletterUnsubscribeToken("Member@Example.TEST");

    expect(verifyNewsletterUnsubscribeToken("member@example.test", token)).toBe(true);
    expect(verifyNewsletterUnsubscribeToken("other@example.test", token)).toBe(false);
    expect(verifyNewsletterUnsubscribeToken("member@example.test", "not-a-token")).toBe(false);
    expect(newsletterUnsubscribePath("Member@Example.TEST")).toBe(
      `/newsletter/unsubscribe?email=member%40example.test&token=${token}`,
    );
  });
});
