import { describe, expect, it } from "vitest";
import { createBootstrapPassword } from "@/server/bootstrap-credential";
import {
  PASSWORD_MAXIMUM_LENGTH,
  PASSWORD_MINIMUM_LENGTH,
  getPasswordValidationError,
} from "@/lib/password-policy";

describe("the initial credential an invited account is created with", () => {
  it("meets the password policy on every mint", () => {
    // The previous value was a bare base64url string, which only passes when the
    // random bytes happen to contain a `-` or `_` — so about one invitation in
    // eight was rejected by the sign-up endpoint.
    for (let index = 0; index < 2_000; index += 1) {
      expect(getPasswordValidationError(createBootstrapPassword())).toBeNull();
    }
  });

  it("stays inside the lengths the auth library accepts", () => {
    for (let index = 0; index < 200; index += 1) {
      const password = createBootstrapPassword();
      expect(password.length).toBeGreaterThanOrEqual(PASSWORD_MINIMUM_LENGTH);
      expect(password.length).toBeLessThanOrEqual(PASSWORD_MAXIMUM_LENGTH);
    }
  });

  it("never reuses a credential", () => {
    const minted = new Set(
      Array.from({ length: 300 }, () => createBootstrapPassword()),
    );
    expect(minted.size).toBe(300);
  });
});
