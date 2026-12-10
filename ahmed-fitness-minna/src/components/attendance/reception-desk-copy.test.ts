import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import type { AttendanceCheckInResult } from "@/server/attendance-service";
import {
  SCAN_DUPLICATE_MS,
  SCAN_HOLD_MS,
  connectionFailureMessage,
  deskFailureMessage,
  resultText,
  resultTone,
} from "@/components/attendance/AttendanceWorkspacePanel";

const source = readFileSync(
  fileURLToPath(new URL("../../../src/components/attendance/AttendanceWorkspacePanel.tsx", import.meta.url)),
  "utf8",
);

/** The text between two markers, so an assertion is pinned to one function. */
function between(startMarker: string, endMarker: string): string {
  const start = source.indexOf(startMarker);
  expect(start, startMarker).toBeGreaterThan(-1);
  const end = source.indexOf(endMarker, start);
  expect(end, endMarker).toBeGreaterThan(start);
  return source.slice(start, end);
}

function allowed(member: { fullName: string; memberNumber: string }, status: "checked_in" | "already_checked_in"): AttendanceCheckInResult {
  return {
    status,
    eligible: true,
    member,
    planName: "Monthly",
    expiresAt: null,
    attendance: {
      id: "attendance-1",
      memberName: member.fullName,
      memberNumber: member.memberNumber,
      planName: "Monthly",
      checkInDate: "2026-12-08",
      checkedInAt: "2026-12-08T09:00:00.000Z",
      checkedInBy: "Reception Desk",
      source: "qr",
    },
  };
}

function denied(reason: string, member: { fullName: string; memberNumber: string } | null): AttendanceCheckInResult {
  return { status: "denied", eligible: false, reason, member };
}

describe("reception desk failure copy", () => {
  it("never repeats a body that is not a sentence the desk can act on", () => {
    const leaked = [
      "500 Internal Server Error",
      "MongoServerError: E11000 duplicate key error",
      "<!DOCTYPE html><html><head><title>502 Bad Gateway</title>",
      "NEXT_HTTP_ERROR_FALLBACK;404",
      "Failed to fetch",
      "attendance:verify",
      "Cannot read properties of undefined (reading 'gymId')",
    ];
    for (const body of leaked) {
      const message = deskFailureMessage(500, body);
      expect(message, body).toBe(
        "The check-in was not recorded. Scan again, or use manual member-number lookup.",
      );
      expect(message).not.toMatch(/500|Mongo|html|undefined|attendance:verify/);
    }
  });

  it("replaces a server sentence that names a field instead of a person", () => {
    expect(deskFailureMessage(400, "Enter a valid membership QR pass.")).toBe(
      "That code could not be read as a membership pass. Ask the member to open their digital pass.",
    );
    expect(deskFailureMessage(400, "Enter a valid member number.")).toBe(
      "That member number does not look right. Check it and try again.",
    );
    expect(deskFailureMessage(413, "Request body is too large.")).toBe(
      "That pass was too long to send. Try again, or use manual member-number lookup.",
    );
  });

  it("explains an ended session without naming the authentication stack", () => {
    expect(deskFailureMessage(401, "Authentication required.")).toBe(
      "Your session has ended. Sign in again to keep recording attendance.",
    );
    expect(deskFailureMessage(401, null)).toContain("Sign in again");
  });

  it("separates access that was withdrawn from access that still needs setting up", () => {
    expect(deskFailureMessage(403, "You do not have permission.")).toBe(
      "This account can no longer record attendance. Ask the gym owner to check your access.",
    );
    expect(deskFailureMessage(403, "Verify your email address before using this part of the gym.")).toBe(
      "This account needs its email address confirmed before it can record attendance.",
    );
    expect(deskFailureMessage(403, "Complete multi-factor authentication setup first.")).toBe(
      "This account needs its security setup completed before it can record attendance.",
    );
  });

  it("turns the rate limit into an instruction rather than a fault", () => {
    expect(deskFailureMessage(429, "Too many scans. Try again later.")).toBe(
      "That is more than one check-in a moment. Wait a few seconds and try again.",
    );
  });

  it("distinguishes an unreadable code from a pass the records do not know", () => {
    expect(deskFailureMessage(404, "Membership pass not recognized.")).toBe(
      "That pass was not recognised. Ask the member for a current pass, or check the member number.",
    );
    expect(deskFailureMessage(404, null)).toContain("not recognised");
  });

  it("says a temporary outage recorded nothing", () => {
    const message = deskFailureMessage(503, "Attendance verification is temporarily unavailable.");
    expect(message).toBe("We could not verify the membership just now. Nothing was recorded. Try again in a moment.");
  });

  it("tells the desk that an unreachable server wrote no attendance", () => {
    expect(connectionFailureMessage(true)).toContain("offline");
    expect(connectionFailureMessage(true)).toContain("Nothing was recorded");
    expect(connectionFailureMessage(false)).toContain("could not reach");
    expect(connectionFailureMessage(false)).toContain("Nothing was recorded");
  });

  it("holds one pass long enough to keep a single record", () => {
    expect(SCAN_HOLD_MS).toBeGreaterThanOrEqual(900);
    expect(SCAN_HOLD_MS).toBeLessThanOrEqual(2500);
    expect(SCAN_DUPLICATE_MS).toBeGreaterThanOrEqual(SCAN_HOLD_MS);
  });
});

describe("reception desk verdict panel", () => {
  it("pairs each denial with the next step someone can take", () => {
    const member = { fullName: "Ada Okafor", memberNumber: "AF-000123" };
    expect(resultText(denied("expired", member))).toBe(
      "Ada Okafor’s membership has expired. Ask them to renew at the desk.",
    );
    expect(resultText(denied("cancelled", member))).toContain("Ada Okafor’s membership has been cancelled.");
    expect(resultText(denied("suspended", member))).toContain("reactivated");
    expect(resultText(denied("not_started", member))).toBe("Ada Okafor’s membership has not started yet.");
    expect(resultText(denied("not_found", null))).toBe("No valid membership was found for this pass.");
  });

  it("names the member in a sentence instead of prefixing a bare verdict", () => {
    const member = { fullName: "Ada Okafor", memberNumber: "AF-000123" };
    for (const reason of ["account_suspended", "access_restriction", "cancelled", "expired", "not_started", "suspended"]) {
      const text = resultText(denied(reason, member));
      expect(text.startsWith("Ada Okafor’s ")).toBe(true);
      expect(text).not.toContain(":");
      expect(text).not.toMatch(/[a-z]+_[a-z]+/);
    }
  });

  it("never claims a recorded check-in without a server result", () => {
    const text = resultText(allowed({ fullName: "Ada Okafor", memberNumber: "AF-000123" }, "checked_in"));
    expect(text).toBe("Ada Okafor checked in successfully.");
    expect(resultText(denied("expired", { fullName: "Ada Okafor", memberNumber: "AF-000123" }))).not.toContain("successfully");
    expect(resultText(denied("unrecognised_reason", null))).toBe("Access is not eligible for this member.");
  });

  it("uses a warning tone for membership states and an error tone for untrusted passes", () => {
    expect(resultTone(allowed({ fullName: "Ada", memberNumber: "AF-1" }, "checked_in"))).toBe("success");
    expect(resultTone(allowed({ fullName: "Ada", memberNumber: "AF-1" }, "already_checked_in"))).toBe("warning");
    expect(resultTone(denied("expired", null))).toBe("warning");
    expect(resultTone(denied("access_restriction", null))).toBe("warning");
    expect(resultTone(denied("member_not_found", null))).toBe("error");
    expect(resultTone(denied("account_suspended", null))).toBe("error");
    expect(resultTone(denied("unrecognised_reason", null))).toBe("error");
  });
});

describe("the scanner stays ready for the next member", () => {
  const submit = between("const submitCheckIn = useCallback", "\n  }, [initialData.date, loadDirectory");
  const start = between("async function startCamera()", "\n  function submitManual");

  it("never closes the camera when a scan is sent", () => {
    expect(submit).not.toContain("stopCamera();\n    try");
    expect(submit.match(/stopCamera\(\);/g) ?? []).toHaveLength(1);
    // …and that single stop is the dead session, not an ordinary scan.
    expect(submit.slice(0, submit.indexOf("stopCamera();"))).toContain("session has ended");
  });

  it("re-arms the reader after every attempt, including a failed one", () => {
    const settled = submit.slice(submit.indexOf("} finally {"));
    expect(settled).toContain("holdUntilRef.current = Date.now() + SCAN_HOLD_MS;");
    expect(settled).toContain("scanInFlightRef.current = false;");
  });

  it("suppresses a repeated pass without suppressing a manual lookup", () => {
    expect(submit).toContain('const isQrPass = "passCode" in payload;');
    expect(submit).toContain("if (isQrPass) lastPassRef.current =");
    expect(start).toContain("if (now < holdUntilRef.current) return;");
    expect(start).toContain("last.code === passCode && now - last.at < SCAN_DUPLICATE_MS");
  });

  it("notices a camera that disappears mid-shift", () => {
    expect(start).toContain('addEventListener("ended"');
    expect(start).toContain("CAMERA_FAULT_MESSAGE");
  });

  it("keeps status codes and library wording out of what the desk reads", () => {
    const deskMessages = [
      ...[400, 401, 403, 404, 413, 429, 500, 503].map((status) => deskFailureMessage(status, null)),
      connectionFailureMessage(true),
      connectionFailureMessage(false),
    ];
    for (const message of deskMessages) {
      expect(message).not.toMatch(/\b(400|401|403|404|413|429|500|503)\b/);
      expect(message).not.toMatch(/api|http|fetch|json|token|session_id|E11000/i);
      expect(message).toMatch(/[a-z]/);
    }
  });
});
