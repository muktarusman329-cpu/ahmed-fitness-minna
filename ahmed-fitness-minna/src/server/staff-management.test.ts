import { describe, expect, it } from "vitest";
import type { AuthActor } from "@/lib/authorization";
import { validateStaffPermissionAssignment } from "@/server/staff-management";

function actor(role: AuthActor["role"], permissions: AuthActor["permissions"]): AuthActor {
  return {
    userId: "actor-1",
    name: "Staff member",
    email: "staff@example.test",
    role,
    permissions,
    twoFactorEnabled: true,
  };
}

describe("staff permission assignment", () => {
  it("allows administrators to grant only permissions they hold", () => {
    const manager = actor("Administrator", ["staff:write", "members:read"]);

    expect(validateStaffPermissionAssignment(manager, "Administrator", ["members:read"])).toEqual([
      "members:read",
    ]);
    expect(() =>
      validateStaffPermissionAssignment(manager, "Administrator", ["settings:write"]),
    ).toThrow("Administrators cannot grant permissions they do not hold.");
  });

  it("limits trainer and reception role permissions", () => {
    const owner = actor("Owner", []);

    expect(
      validateStaffPermissionAssignment(owner, "Trainer", ["members:private:read"]),
    ).toEqual(["members:private:read"]);
    expect(() =>
      validateStaffPermissionAssignment(owner, "Trainer", ["members:suspend"]),
    ).toThrow("Trainer accounts can only receive approved member-profile access.");
    expect(() =>
      validateStaffPermissionAssignment(owner, "Reception", ["attendance:verify"]),
    ).toThrow("Reception accounts receive entrance access from their role.");
  });
});
