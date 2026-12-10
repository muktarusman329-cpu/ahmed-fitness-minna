import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import type { AttendanceCheckInResult } from "@/server/attendance-service";
import {
  checkInFailureToast,
  checkInToast,
  scannerFailureToast,
} from "@/components/attendance/AttendanceWorkspacePanel";

const root = fileURLToPath(new URL("../../..", import.meta.url));

function allowed(member: { fullName: string; memberNumber: string }, status: "checked_in" | "already_checked_in"): AttendanceCheckInResult {
  const attendance = {
    id: "attendance-1",
    memberName: member.fullName,
    memberNumber: member.memberNumber,
    planName: "Monthly",
    checkInDate: "2026-12-08",
    checkedInAt: "2026-12-08T09:00:00.000Z",
    checkedInBy: "Reception Desk",
    source: "qr" as const,
  };
  return { status, eligible: true, member, planName: "Monthly", expiresAt: null, attendance };
}

function denied(reason: string, member: { fullName: string; memberNumber: string } | null): AttendanceCheckInResult {
  return { status: "denied", eligible: false, reason, member };
}

describe("reception check-in notifications", () => {
  it("celebrates a verified check-in with the shortest, non-blocking timing", () => {
    const toast = checkInToast(allowed({ fullName: "Ada Okafor", memberNumber: "AF-000123" }, "checked_in"));
    expect(toast).toMatchObject({ title: "Checked in", variant: "success", duration: 3600 });
    expect(toast.description).toContain("Ada Okafor");
    expect(toast.description).toContain("AF-000123");
  });

  it("treats a duplicate scan as a warning rather than an error", () => {
    const toast = checkInToast(allowed({ fullName: "Ada Okafor", memberNumber: "AF-000123" }, "already_checked_in"));
    expect(toast.variant).toBe("warning");
    expect(toast.title).toBe("Already checked in today");
  });

  it("warns for membership states reception can act on", () => {
    for (const reason of ["expired", "suspended", "cancelled", "not_started", "access_restriction"]) {
      const toast = checkInToast(denied(reason, { fullName: "Ada Okafor", memberNumber: "AF-000123" }));
      expect(toast.variant, reason).toBe("warning");
      expect(toast.title, reason).not.toBe("Check-in denied");
      expect(toast.description, reason).toContain("AF-000123");
    }
  });

  it("reports unknown passes and blocked accounts as errors", () => {
    for (const reason of ["member_not_found", "not_found", "account_suspended"]) {
      expect(checkInToast(denied(reason, null)).variant, reason).toBe("error");
    }
  });

  it("keeps a safe fallback for an unrecognised server reason without leaking it", () => {
    const toast = checkInToast(denied("provider_detail_token_abc123", null));
    expect(toast).toMatchObject({ title: "Check-in denied", variant: "warning" });
    expect(toast.description).not.toContain("provider_detail_token_abc123");
  });

  it("separates scanner faults from membership verdicts", () => {
    expect(scannerFailureToast("No camera was found.")).toEqual({
      title: "Scanner unavailable",
      description: "No camera was found.",
      variant: "error",
      duration: 6500,
    });
    expect(checkInFailureToast("Membership pass not recognized.").title).toBe("Check-in failed");
  });

  it("announces list refreshes only when a verification triggered them", () => {
    const source = readFileSync(root + "src/components/attendance/AttendanceWorkspacePanel.tsx", "utf8");
    expect(source).toMatch(/if \(announce\) \{/);
    // Route effects and pagination report inside the records panel instead.
    expect(source).toContain("void loadDirectory(page, date);");
    expect(source).toContain("await loadDirectory(1, initialData.date, true);");
  });
});
