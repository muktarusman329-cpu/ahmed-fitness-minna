import { describe, expect, it } from "vitest";
import {
  getPasswordRequirements,
  getPasswordStrength,
  getPasswordValidationError,
} from "@/lib/password-policy";

describe("password policy", () => {
  it("accepts a password meeting the existing server length and composition policy", () => {
    expect(getPasswordValidationError("ValidPassword1!")).toBeNull();
    expect(getPasswordStrength("ValidPassword1!")).toBe("Strong");
  });

  it("keeps the existing 12-character server minimum while displaying the 8-character baseline", () => {
    const requirements = getPasswordRequirements("Valid1!");
    expect(requirements[0].isMet).toBe(false);
    expect(getPasswordValidationError("ValidPass1!")).toContain("12 characters");
  });

  it("requires each requested character category", () => {
    expect(getPasswordValidationError("validpassword1!")).toContain("uppercase letter");
    expect(getPasswordValidationError("VALIDPASSWORD1!")).toContain("lowercase letter");
    expect(getPasswordValidationError("ValidPassword!!")).toContain("number");
    expect(getPasswordValidationError("ValidPassword12")).toContain("special character");
  });

  it("rejects passwords above Better Auth's configured maximum", () => {
    expect(getPasswordValidationError(`ValidPassword1!${"a".repeat(114)}`)).toContain("128 characters");
  });

  it("reports all four live strength states", () => {
    expect(getPasswordStrength("a")).toBe("Weak");
    expect(getPasswordStrength("abcde1")).toBe("Fair");
    expect(getPasswordStrength("Abcdefgh1")).toBe("Good");
    expect(getPasswordStrength("ValidPassword1!")).toBe("Strong");
  });
});
