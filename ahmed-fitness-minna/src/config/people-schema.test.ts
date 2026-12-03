import { describe, expect, it } from "vitest";
import {
  memberProfilePatchSchema,
  staffPermissionsSchema,
  trainerProfileInputSchema,
} from "@/config/people-schema";

describe("people management input schemas", () => {
  it("accepts a strict partial member update without filling hidden fields", () => {
    expect(memberProfilePatchSchema.parse({ fullName: "Member Name" })).toEqual({
      fullName: "Member Name",
    });
    expect(memberProfilePatchSchema.safeParse({ role: "Owner" }).success).toBe(false);
    expect(
      memberProfilePatchSchema.safeParse({
        profilePhotoPath: "https://images.example.test/photo.jpg",
      }).success,
    ).toBe(false);
  });

  it("validates trainer availability slots and profile fields", () => {
    const valid = trainerProfileInputSchema.safeParse({
      title: "Strength Coach",
      availability: [{ dayOfWeek: 1, start: "09:00", end: "17:00" }],
    });
    const invalid = trainerProfileInputSchema.safeParse({
      title: "Strength Coach",
      availability: [{ dayOfWeek: 1, start: "17:00", end: "09:00" }],
    });

    expect(valid.success).toBe(true);
    expect(invalid.success).toBe(false);
  });

  it("accepts only known staff permission identifiers", () => {
    expect(staffPermissionsSchema.safeParse({ permissions: ["members:read"] }).success).toBe(true);
    expect(staffPermissionsSchema.safeParse({ permissions: ["users:promote"] }).success).toBe(false);
    expect(staffPermissionsSchema.safeParse({ permissions: ["members:read"], role: "Owner" }).success).toBe(false);
  });
});
