import { describe, expect, it } from "vitest";
import {
  escapeHtml,
  renderEmailOtpEmail,
  renderNewsletterConfirmationEmail,
  renderPasswordChangedEmail,
  renderPasswordResetEmail,
  renderTwoFactorStatusEmail,
  renderVerificationEmail,
  renderWelcomeEmail,
  type EmailIdentity,
} from "@/lib/email-templates";
import { rawConfig } from "../../gym.config";

const identity: EmailIdentity = {
  appName: "LAMAR FITNESS",
  siteUrl: "https://gym.example.test",
};
const when = new Date("2026-12-08T10:15:30.000Z");

const renderers = [
  {
    name: "welcome",
    render: () =>
      renderWelcomeEmail(identity, {
        displayName: "Amina Yusuf",
        signInUrl: `${identity.siteUrl}/login`,
      }),
  },
  {
    name: "verification",
    render: () =>
      renderVerificationEmail(identity, {
        displayName: "Amina Yusuf",
        url: "https://gym.example.test/verify-email?token=abc123",
      }),
  },
  {
    name: "email sign-in code",
    render: () =>
      renderEmailOtpEmail(identity, {
        displayName: "Amina Yusuf",
        otp: "491207",
        lifetimeMinutes: 5,
      }),
  },
  {
    name: "password reset",
    render: () =>
      renderPasswordResetEmail(identity, {
        displayName: "Amina Yusuf",
        url: "https://gym.example.test/reset-password?token=abc123",
      }),
  },
  {
    name: "password changed",
    render: () =>
      renderPasswordChangedEmail(identity, {
        displayName: "Amina Yusuf",
        occurredAt: when,
        forgotPasswordUrl: `${identity.siteUrl}/forgot-password`,
      }),
  },
  {
    name: "two-factor enabled",
    render: () =>
      renderTwoFactorStatusEmail(identity, {
        displayName: "Amina Yusuf",
        enabled: true,
        occurredAt: when,
        securityUrl: `${identity.siteUrl}/account/security`,
      }),
  },
  {
    name: "two-factor disabled",
    render: () =>
      renderTwoFactorStatusEmail(identity, {
        displayName: "Amina Yusuf",
        enabled: false,
        occurredAt: when,
        securityUrl: `${identity.siteUrl}/admin/security`,
      }),
  },
  {
    name: "newsletter confirmation",
    render: () =>
      renderNewsletterConfirmationEmail(identity, {
        email: "visitor@example.test",
        url: "https://gym.example.test/newsletter/confirm?token=abc123",
      }),
  },
] as const;

describe("brand email template layout", () => {
  it.each(renderers)("renders $name as a complete responsive document", ({ render }) => {
    const email = render();

    expect(email.subject.length).toBeGreaterThan(8);
    expect(email.html.startsWith("<!DOCTYPE html>")).toBe(true);
    expect(email.html).toContain('name="viewport" content="width=device-width, initial-scale=1"');
    expect(email.html).toContain("@media only screen and (max-width:620px)");
    expect(email.html).toContain('role="presentation"');
    expect(email.html).toContain(rawConfig.brand.tagline.toUpperCase());
  });

  it.each(renderers)("keeps $name inside the approved brand palette and font stack", ({ render }) => {
    const { html } = render();

    expect(html).toContain("-apple-system");
    const hexColors = new Set(
      (html.match(/#[0-9a-fA-F]{6}\b/g) ?? []).map((value) => value.toUpperCase()),
    );
    expect([...hexColors].sort()).toEqual([
      "#0A0A0A",
      "#B31515",
      "#E02020",
      "#F3F3F3",
      "#FFFFFF",
    ]);
  });

  it("pairs the call-to-action label with ink on accent, as the site does", () => {
    const { html } = renderWelcomeEmail(identity, {
      displayName: "Amina Yusuf",
      signInUrl: `${identity.siteUrl}/login`,
    });

    expect(html).toContain('bgcolor="#E02020"');
    expect(html).toContain("letter-spacing:0.4px;color:#0A0A0A;");
  });

  it("keeps a quote out of style attributes so the CSS is not truncated", () => {
    const { html } = renderWelcomeEmail(identity, {
      displayName: "Amina Yusuf",
      signInUrl: `${identity.siteUrl}/login`,
    });

    // The wordmark declaration list must survive the font stack inside the value.
    expect(html).toContain("Arial, sans-serif;font-size:22px;font-weight:700");
    expect(html).toContain("Arial, sans-serif;font-size:15px;font-weight:700");
  });

  it("widens the call-to-action to the card on narrow screens", () => {
    const { html } = renderWelcomeEmail(identity, {
      displayName: "Amina Yusuf",
      signInUrl: `${identity.siteUrl}/login`,
    });

    expect(html).toContain(".email-action{width:100%!important;}");
  });

  it.each(renderers)("keeps a usable link in the $name plain-text fallback", ({ render }) => {
    const email = render();

    expect(email.text).not.toContain("<");
    expect(email.text).toContain(identity.appName.toUpperCase());
    expect(email.text).toMatch(/https:\/\//);
  });
});

describe("brand email template content", () => {
  it("greets the recipient by first name and falls back politely", () => {
    const named = renderWelcomeEmail(identity, {
      displayName: "Amina Yusuf",
      signInUrl: `${identity.siteUrl}/login`,
    });
    const unnamed = renderWelcomeEmail(identity, {
      displayName: "   ",
      signInUrl: `${identity.siteUrl}/login`,
    });

    expect(named.html).toContain("Welcome, Amina");
    expect(unnamed.html).toContain("Welcome, there");
  });

  it("states the two-factor change that happened", () => {
    const enabled = renderTwoFactorStatusEmail(identity, {
      displayName: "Amina Yusuf",
      enabled: true,
      occurredAt: when,
      securityUrl: `${identity.siteUrl}/account/security`,
    });
    const disabled = renderTwoFactorStatusEmail(identity, {
      displayName: "Amina Yusuf",
      enabled: false,
      occurredAt: when,
      securityUrl: `${identity.siteUrl}/account/security`,
    });

    expect(enabled.subject).toMatch(/enabled on your .* account/);
    expect(enabled.html).toContain("Two-factor authentication is on");
    expect(disabled.subject).toMatch(/disabled on your .* account/);
    expect(disabled.html).toContain("Two-factor authentication is off");
    for (const email of [enabled, disabled]) {
      expect(email.html).toContain("2026-12-08 10:15:30 UTC");
      expect(email.text).toContain("When: 2026-12-08 10:15:30 UTC");
    }
  });

  it("keeps the newsletter subject stable for existing confirmations", () => {
    const email = renderNewsletterConfirmationEmail(identity, {
      email: "visitor@example.test",
      url: "https://gym.example.test/newsletter/confirm?token=abc123",
    });

    expect(email.subject).toBe("Confirm your newsletter subscription");
    expect(email.text).toContain("token=abc123");
  });
});

describe("brand email template injection safety", () => {
  it("escapes the display name in the heading and the text fallback stays literal", () => {
    const email = renderWelcomeEmail(identity, {
      displayName: '<script id="x">Bad</script>',
      signInUrl: `${identity.siteUrl}/login`,
    });

    expect(email.html).not.toContain("<script");
    expect(email.html).toContain("&lt;script");
    // Plain-text parts are not markup, so only the greeting's first word survives.
    expect(email.text).toContain("Welcome, <script");
    expect(email.text).not.toContain("&lt;");
  });

  it("escapes ampersands in tokenised links before they enter an href", () => {
    const email = renderVerificationEmail(identity, {
      displayName: "Amina",
      url: "https://gym.example.test/api/auth/verify-email?token=abc&mode=link",
    });

    expect(email.html).toContain("token=abc&amp;mode=link");
    expect(email.text).toContain("token=abc&mode=link");
  });

  it("refuses to turn a javascript: URL into a button", () => {
    const email = renderVerificationEmail(identity, {
      displayName: "Amina",
      url: "javascript:alert(1)",
    });

    expect(email.html).not.toContain("javascript:");
    expect(email.html).not.toContain("Verify email address</a>");
  });

  it("escapes the configured brand name where it is rendered as text", () => {
    const email = renderWelcomeEmail(
      { ...identity, appName: 'Bad"Name' },
      { displayName: "Amina", signInUrl: `${identity.siteUrl}/login` },
    );

    expect(email.html).toContain("Bad&quot;Name");
    expect(email.text).toContain('Bad"Name');
  });

  it("drops the site link when the configured origin is not a URL", () => {
    const email = renderWelcomeEmail(
      { appName: "LAMAR FITNESS", siteUrl: "not a url" },
      { displayName: "Amina", signInUrl: `${identity.siteUrl}/login` },
    );

    expect(email.html).not.toContain('href="not a url"');
  });

  it("exposes escaping for reuse", () => {
    expect(escapeHtml(`<a href="x">'y'</a>`)).toBe(
      "&lt;a href=&quot;x&quot;&gt;&#39;y&#39;&lt;/a&gt;",
    );
  });
});
