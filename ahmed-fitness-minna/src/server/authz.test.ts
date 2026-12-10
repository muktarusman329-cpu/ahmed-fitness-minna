import { afterEach, describe, expect, it, vi } from "vitest";
import type { AuthActor } from "@/lib/authorization";
import { hasTrustedMutationOrigin } from "@/server/authz";
import {
  canAccessMemberWith,
  hasPermission,
  hasSatisfiedRoleMfa,
  hasVerifiedEmail,
  isAccountSuspended,
  STAFF_PROVISIONING_ROLES,
} from "@/lib/authorization";

const originalEnv = {
  authURL: process.env.BETTER_AUTH_URL,
  siteURL: process.env.NEXT_PUBLIC_SITE_URL,
};

afterEach(() => {
  if (originalEnv.authURL === undefined) delete process.env.BETTER_AUTH_URL;
  else process.env.BETTER_AUTH_URL = originalEnv.authURL;

  if (originalEnv.siteURL === undefined) delete process.env.NEXT_PUBLIC_SITE_URL;
  else process.env.NEXT_PUBLIC_SITE_URL = originalEnv.siteURL;

});

function actor(role: AuthActor["role"], userId = "actor-1"): AuthActor {
  return {
    userId,
    name: "Test User",
    email: "test@example.com",
    role,
    permissions: [],
    twoFactorEnabled: role !== "Owner" && role !== "Administrator",
  };
}

describe("server authorization policies", () => {
  it("limits a member to their own record", async () => {
    const isAssigned = vi.fn(async () => false);
    expect(await canAccessMemberWith(actor("Member", "member-1"), "member-1", isAssigned)).toBe(true);
    expect(await canAccessMemberWith(actor("Member", "member-1"), "member-2", isAssigned)).toBe(false);
  });

  it("limits trainers to assigned members", async () => {
    const assigned = vi.fn(async (_trainerId: string, memberId: string) => memberId === "member-1");

    expect(await canAccessMemberWith(actor("Trainer", "trainer-1"), "member-1", assigned)).toBe(true);
    expect(await canAccessMemberWith(actor("Trainer", "trainer-1"), "member-2", assigned)).toBe(false);
    expect(assigned).toHaveBeenCalledTimes(2);
  });

  it("requires explicit permissions for administrators and grants owners full access", () => {
    const manager: AuthActor = {
      ...actor("Administrator"),
      permissions: ["members:read", "settings:write"],
    };

    expect(hasPermission(manager, "members:read")).toBe(true);
    expect(hasPermission(manager, "members:create")).toBe(false);
    expect(hasPermission(manager, "settings:read")).toBe(true);
    expect(hasPermission(actor("Owner"), "members:create")).toBe(true);
    expect(hasPermission(actor("Owner"), "settings:write")).toBe(true);
    expect(hasPermission(actor("Administrator"), "settings:write")).toBe(false);
  });

  it("trusts only the canonical local origin and explicitly configured site origin", () => {
    process.env.BETTER_AUTH_URL = "";
    process.env.NEXT_PUBLIC_SITE_URL = "https://localhost:3000";

    expect(
      hasTrustedMutationOrigin(new Headers({ origin: "http://127.0.0.1:3000" })),
    ).toBe(true);
    expect(
      hasTrustedMutationOrigin(new Headers({ origin: "https://localhost:3000" })),
    ).toBe(true);
    expect(
      hasTrustedMutationOrigin(new Headers({ origin: "http://127.0.0.1:3001" })),
    ).toBe(false);
    expect(
      hasTrustedMutationOrigin(new Headers({ origin: "http://127.0.0.1.evil:3000" })),
    ).toBe(false);
  });

  it("requires MFA for privileged roles and never exposes owner in staff provisioning roles", () => {
    expect(hasSatisfiedRoleMfa(actor("Owner"))).toBe(false);
    expect(hasSatisfiedRoleMfa({ ...actor("Owner"), twoFactorEnabled: true })).toBe(true);
    expect(
      hasSatisfiedRoleMfa({ ...actor("Administrator"), twoFactorEnabled: true }),
    ).toBe(true);
    expect(hasSatisfiedRoleMfa(actor("Member"))).toBe(true);
    expect(hasSatisfiedRoleMfa(actor("Reception"))).toBe(true);
    expect(hasSatisfiedRoleMfa(actor("Owner"), false)).toBe(true);
    expect(hasSatisfiedRoleMfa(actor("Administrator"), false)).toBe(true);
    expect(STAFF_PROVISIONING_ROLES).toEqual(["Administrator", "Trainer", "Reception"]);
    expect(STAFF_PROVISIONING_ROLES).not.toContain("Owner");
  });

  it("limits reception staff to entrance verification", () => {
    const receptionist = actor("Reception");
    expect(hasPermission(receptionist, "attendance:verify")).toBe(true);
    expect(hasPermission(receptionist, "members:read")).toBe(false);
  });

  it("does not grant reception access to member records", async () => {
    const isAssigned = vi.fn(async () => true);
    expect(
      await canAccessMemberWith(actor("Reception"), "member-1", isAssigned),
    ).toBe(false);
    expect(isAssigned).not.toHaveBeenCalled();
  });

  it("fails closed when an account has a suspension marker", () => {
    expect(isAccountSuspended(undefined)).toBe(false);
    expect(isAccountSuspended(null)).toBe(false);
    expect(isAccountSuspended(new Date())).toBe(true);
    expect(isAccountSuspended("invalid-database-value")).toBe(true);
  });

  it("refuses an emailed-code enrolment for privileged staff", () => {
    // A member who enabled email codes and was then promoted still reports
    // `twoFactorEnabled`, so the enrolled method is what unlocks staff access.
    expect(
      hasSatisfiedRoleMfa({
        ...actor("Owner"),
        twoFactorEnabled: true,
        twoFactorMethod: "otp",
      }),
    ).toBe(false);
    expect(
      hasSatisfiedRoleMfa({
        ...actor("Administrator"),
        twoFactorEnabled: true,
        twoFactorMethod: "otp",
      }),
    ).toBe(false);
    expect(
      hasSatisfiedRoleMfa({
        ...actor("Administrator"),
        twoFactorEnabled: true,
        twoFactorMethod: "totp",
      }),
    ).toBe(true);
    expect(
      hasSatisfiedRoleMfa({ ...actor("Member"), twoFactorMethod: "otp" }),
    ).toBe(true);
    expect(
      hasSatisfiedRoleMfa({ ...actor("Owner"), twoFactorEnabled: true }, false),
    ).toBe(true);
  });

  it("locks protected access to verified addresses only when verification is on", () => {
    expect(hasVerifiedEmail({ ...actor("Member"), emailVerified: false })).toBe(false);
    expect(hasVerifiedEmail({ ...actor("Member"), emailVerified: true })).toBe(true);
    // An environment that never issued a link cannot hold the account to it.
    expect(hasVerifiedEmail(actor("Member"), false)).toBe(true);
    expect(hasVerifiedEmail(actor("Owner"))).toBe(true);
    expect(hasVerifiedEmail({ ...actor("Owner"), emailVerified: false }, false)).toBe(true);
  });
});
