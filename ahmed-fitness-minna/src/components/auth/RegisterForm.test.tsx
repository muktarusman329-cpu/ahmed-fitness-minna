import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));
vi.mock("@/components/ui/ToastProvider", () => ({
  useToast: () => ({ showToast: vi.fn() }),
}));
vi.mock("@/lib/auth-client", () => ({
  authClient: {
    signUp: { email: vi.fn() },
    sendVerificationEmail: vi.fn(),
  },
}));

import { RegisterForm, studentOfferCopy } from "./AuthForms";

function renderRegister(googleEnabled = false): string {
  return renderToStaticMarkup(<RegisterForm googleEnabled={googleEnabled} />);
}

/**
 * The registration flow is three steps. A static render only ever shows the first one, so these
 * assertions pin what step 1 must contain and what it must not ask for yet.
 */
describe("registration first step", () => {
  it("collects only the name and the email address", () => {
    const html = renderRegister();

    expect(html).toContain('id="register-name"');
    expect(html).toContain(">Full name<");
    expect(html).toContain('id="register-email"');
    expect(html).toContain(">Email address<");
    // The password step is a separate step, so its controls are not on this screen at all.
    expect(html).not.toContain('id="register-password"');
    expect(html).not.toContain('id="register-confirm-password"');
  });

  it("offers Continue as the only submit action", () => {
    const html = renderRegister();

    expect(html).toMatch(/<button[^>]*>\s*Continue\s*<\/button>/);
    expect(html).not.toContain("Create member account");
    expect(html).not.toContain(">Back<");
  });

  it("orients the visitor with a three-step meter", () => {
    const html = renderRegister();

    expect(html).toContain("Step 1 of 3");
    expect(html.match(/<span class="auth-steps__bar[ "]/g)).toHaveLength(3);
    // Only the step reached so far is filled in.
    expect(html.match(/auth-steps__bar is-current/g)).toHaveLength(1);
  });

  it("builds its controls from the shared primitives", () => {
    const html = renderRegister();

    // Continue comes from `Button`, so it carries the shared class family rather than a
    // hand-written one. The Google control is the only other button on the step.
    expect(html.match(/<button\b/g)).toHaveLength(2);
    expect(html).toMatch(/<button[^>]*class="btn btn--primary auth-submit"/);
    // The two text controls come from `TextInput`, so they inherit its label and error wiring.
    expect(html.match(/<input\b(?![^>]*type="checkbox")/g)).toHaveLength(2);
    // The only raw control on the step is the student-account declaration, and DESIGN.md rule 1
    // allows it solely as a checkbox inside the <label> that names it.
    expect(html.match(/<input\b/g)).toHaveLength(3);
    expect(html).toMatch(
      /<label class="auth-choice">\s*<input[^>]*type="checkbox"[^>]*name="studentAccount"/,
    );
    // The declaration is the label itself. The old sentence asked the visitor to "register this
    // account as" something, which is what a checkbox already says.
    expect(html).toContain(">Student account<");
    expect(html).not.toContain("Register this account as");
    expect(html).toContain('for="register-name"');
    expect(html).toContain('for="register-email"');
  });

  it("reads back the tier the declaration selects", () => {
    const html = renderRegister();

    // Unticked is the new-member tier, and the line sits under the box rather than above it.
    expect(html).toMatch(/<p class="auth-offer">\s*10% off your first membership\.\s*<\/p>/);
    // Selecting a state the visitor has not chosen yet would be the same double-answer the
    // three-sentence paragraph had.
    expect(html).not.toContain("20%");
    expect(html).not.toContain("data-selected");
  });

  it("names both tiers from the pricing constants", () => {
    // Whitespace that contains a newline is dropped at a `{expression}` boundary, so a percent
    // rendered from a helper and the word after it on the next source line fuse into "10%off".
    expect(studentOfferCopy(false)).toBe("10% off your first membership.");
    expect(studentOfferCopy(true)).toBe("20% off your membership.");
    expect(studentOfferCopy(true)).not.toMatch(/%\S/);
    // One box, two mutually exclusive tiers: the account is never charged under both.
    expect(studentOfferCopy(true)).not.toContain("10%");
  });

  it("adverts Google as available only when it is configured", () => {
    const unconfigured = renderRegister(false);
    expect(unconfigured).toContain("Google sign-in is not configured for this environment");
    expect(unconfigured).toMatch(/class="auth-oauth-button"[^>]*disabled/);

    const configured = renderRegister(true);
    expect(configured).not.toContain("Google sign-in is not configured");
    expect(configured).not.toMatch(/class="auth-oauth-button"[^>]*disabled/);
  });
});