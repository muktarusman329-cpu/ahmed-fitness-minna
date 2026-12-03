import { describe, expect, it } from "vitest";
import {
  attendanceDirectoryQuerySchema,
  attendanceManualCheckInSchema,
  attendanceScanSchema,
  membershipPassCodeSchema,
} from "./attendance-schema";

describe("attendance request validation", () => {
  it("accepts only versioned high-entropy pass codes", () => {
    expect(membershipPassCodeSchema.safeParse(`AFM1.${"a".repeat(43)}`).success).toBe(true);
    expect(membershipPassCodeSchema.safeParse("AFM1.member-123").success).toBe(false);
    expect(attendanceScanSchema.safeParse({
      passCode: `AFM1.${"a".repeat(43)}`,
      facilityId: "untrusted",
    }).success).toBe(false);
  });

  it("requires a precise member number for manual verification", () => {
    expect(attendanceManualCheckInSchema.safeParse({ memberNumber: "AF-000012" }).success).toBe(true);
    expect(attendanceManualCheckInSchema.safeParse({ memberNumber: "member@example.test" }).success).toBe(false);
  });

  it("rejects impossible dates in attendance filters", () => {
    expect(attendanceDirectoryQuerySchema.safeParse({ date: "2026-02-30" }).success).toBe(false);
    expect(attendanceDirectoryQuerySchema.safeParse({ date: "2026-02-28" }).success).toBe(true);
  });
});
