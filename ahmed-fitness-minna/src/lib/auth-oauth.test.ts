import { describe, expect, it } from "vitest";
import { getOAuthErrorMessage, getOAuthStartErrorMessage } from "@/lib/auth-oauth";

describe("OAuth callback error messages", () => {
  it("returns nothing when there is no error code", () => {
    expect(getOAuthErrorMessage(undefined)).toBeNull();
    expect(getOAuthErrorMessage(null)).toBeNull();
    expect(getOAuthErrorMessage("")).toBeNull();
    expect(getOAuthErrorMessage("   ")).toBeNull();
  });

  it("reports a cancelled Google consent screen as a cancellation", () => {
    expect(getOAuthErrorMessage("access_denied")).toMatch(/cancelled/i);
  });

  it("treats a mismatched or expired state as an attempt that must be restarted", () => {
    for (const code of ["state_mismatch", "state_not_found", "state_expired", "invalid_callback_request"]) {
      expect(getOAuthErrorMessage(code)).toMatch(/expired|could not be verified/i);
    }
  });

  it("points existing accounts back to email and password instead of linking", () => {
    expect(getOAuthErrorMessage("account_not_linked")).toMatch(/email and password/i);
    expect(getOAuthErrorMessage("email_does_not_match")).toMatch(/email and password/i);
    expect(getOAuthErrorMessage("account_already_linked_to_different_user")).toMatch(/email and password/i);
  });

  it("explains provider-side email problems", () => {
    expect(getOAuthErrorMessage("email_not_verified")).toMatch(/verified/i);
    expect(getOAuthErrorMessage("email_not_found")).toMatch(/email address/i);
  });

  it("keeps MFA-mandated staff on the email and authenticator flow", () => {
    const message = getOAuthErrorMessage("unable_to_create_session");
    expect(message).toMatch(/authenticator/i);
    expect(message).toMatch(/owner and administrator/i);
  });

  it("uses a safe generic message for unknown codes", () => {
    const message = getOAuthErrorMessage("<script>alert(1)</script>");
    expect(message).toMatch(/could not be completed/i);
    expect(message).not.toContain("<script>");
  });

  it("uses the first value when the query parameter repeats", () => {
    expect(getOAuthErrorMessage(["access_denied", "state_mismatch"])).toMatch(/cancelled/i);
  });
});

describe("OAuth start failure messages", () => {
  it("explains that the provider is not configured", () => {
    expect(getOAuthStartErrorMessage("PROVIDER_NOT_FOUND")).toMatch(/not configured/i);
  });

  it("reports rate limiting distinctly from other failures", () => {
    expect(getOAuthStartErrorMessage("TOO_MANY_REQUESTS")).toMatch(/too many attempts/i);
  });

  it("falls back to a retry message", () => {
    expect(getOAuthStartErrorMessage(undefined)).toMatch(/try again/i);
    expect(getOAuthStartErrorMessage("UNKNOWN")).toMatch(/try again/i);
  });
});
