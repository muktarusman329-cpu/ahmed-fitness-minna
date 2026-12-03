"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { BrowserQRCodeReader, type IScannerControls } from "@zxing/browser";
import type {
  AttendanceCheckInResult,
  AttendanceDirectory,
} from "@/server/attendance-service";

type Props = {
  initialData: AttendanceDirectory;
  canCheckIn: boolean;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function responseMessage(value: unknown): string | null {
  if (isRecord(value) && typeof value.message === "string") return value.message;
  return null;
}

function readAttendanceDirectory(value: unknown): AttendanceDirectory | null {
  if (
    !isRecord(value) ||
    typeof value.date !== "string" ||
    typeof value.page !== "number" ||
    typeof value.pageSize !== "number" ||
    typeof value.total !== "number" ||
    !Array.isArray(value.records)
  ) {
    return null;
  }
  const records = value.records.filter((record): record is AttendanceDirectory["records"][number] =>
    isRecord(record) &&
    typeof record.id === "string" &&
    typeof record.memberName === "string" &&
    typeof record.memberNumber === "string" &&
    typeof record.planName === "string" &&
    typeof record.checkInDate === "string" &&
    typeof record.checkedInAt === "string" &&
    typeof record.checkedInBy === "string" &&
    (record.source === "qr" || record.source === "manual"),
  );
  if (records.length !== value.records.length) return null;
  return {
    date: value.date,
    page: value.page,
    pageSize: value.pageSize,
    total: value.total,
    records,
  };
}

function readCheckInResult(value: unknown): AttendanceCheckInResult | null {
  if (!isRecord(value) || typeof value.eligible !== "boolean") return null;
  if (value.status === "denied" && value.eligible === false && typeof value.reason === "string") {
    const member = value.member;
    if (
      member !== null &&
      (!isRecord(member) || typeof member.fullName !== "string" || typeof member.memberNumber !== "string")
    ) {
      return null;
    }
    let parsedMember: { fullName: string; memberNumber: string } | null = null;
    if (member !== null) {
      if (
        !isRecord(member) ||
        typeof member.fullName !== "string" ||
        typeof member.memberNumber !== "string"
      ) {
        return null;
      }
      parsedMember = { fullName: member.fullName, memberNumber: member.memberNumber };
    }
    return {
      status: "denied",
      eligible: false,
      reason: value.reason,
      member: parsedMember,
    };
  }
  const attendance = value.attendance;
  if (
    (value.status === "checked_in" || value.status === "already_checked_in") &&
    value.eligible === true &&
    isRecord(value.member) &&
    typeof value.member.fullName === "string" &&
    typeof value.member.memberNumber === "string" &&
    typeof value.planName === "string" &&
    (typeof value.expiresAt === "string" || value.expiresAt === null) &&
    isRecord(attendance) &&
    typeof attendance.id === "string" &&
    typeof attendance.memberName === "string" &&
    typeof attendance.memberNumber === "string" &&
    typeof attendance.planName === "string" &&
    typeof attendance.checkInDate === "string" &&
    typeof attendance.checkedInAt === "string" &&
    typeof attendance.checkedInBy === "string" &&
    (attendance.source === "qr" || attendance.source === "manual")
  ) {
    return {
      status: value.status,
      eligible: true,
      member: {
        fullName: value.member.fullName,
        memberNumber: value.member.memberNumber,
      },
      planName: value.planName,
      expiresAt: value.expiresAt,
      attendance: {
        id: attendance.id,
        memberName: attendance.memberName,
        memberNumber: attendance.memberNumber,
        planName: attendance.planName,
        checkInDate: attendance.checkInDate,
        checkedInAt: attendance.checkedInAt,
        checkedInBy: attendance.checkedInBy,
        source: attendance.source,
      },
    };
  }
  return null;
}

function resultText(result: AttendanceCheckInResult): string {
  if (!result.eligible) {
    const reasons: Record<string, string> = {
      account_suspended: "This account is suspended.",
      access_restriction: "The membership does not allow access at this time or facility.",
      cancelled: "This membership has been cancelled.",
      expired: "This membership has expired.",
      member_not_found: "No active member profile was found.",
      not_found: "No valid membership was found.",
      not_started: "This membership has not started yet.",
      suspended: "This membership is suspended.",
    };
    return result.member
      ? `${result.member.fullName}: ${reasons[result.reason] ?? "Access is not eligible."}`
      : reasons[result.reason] ?? "Access is not eligible.";
  }
  if (result.status === "already_checked_in") {
    return `${result.member.fullName} is already checked in for today.`;
  }
  return `${result.member.fullName} checked in successfully.`;
}

function formatTime(value: string): string {
  return new Intl.DateTimeFormat("en-NG", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Africa/Lagos",
  }).format(new Date(value));
}

function cameraErrorMessage(error: unknown): string {
  if (error instanceof DOMException) {
    if (error.name === "NotAllowedError" || error.name === "PermissionDeniedError") {
      return "Camera permission was denied. Allow camera access or use manual member-number lookup.";
    }
    if (error.name === "NotFoundError" || error.name === "DevicesNotFoundError") {
      return "No camera was found. Use manual member-number lookup instead.";
    }
  }
  return "Camera access is unavailable. Use manual member-number lookup instead.";
}

export function AttendanceWorkspacePanel({ initialData, canCheckIn }: Props) {
  const [directory, setDirectory] = useState(initialData);
  const [date, setDate] = useState(initialData.date);
  const [page, setPage] = useState(1);
  const [memberNumber, setMemberNumber] = useState("");
  const [feedback, setFeedback] = useState("");
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraStarting, setCameraStarting] = useState(false);
  const [listError, setListError] = useState("");
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scannerControlsRef = useRef<IScannerControls | null>(null);
  const cameraAttemptRef = useRef(0);
  const scanInFlightRef = useRef(false);

  const loadDirectory = useCallback(async (requestedPage: number, requestedDate: string) => {
    setListError("");
    try {
      const params = new URLSearchParams({
        date: requestedDate,
        page: String(requestedPage),
        pageSize: String(initialData.pageSize),
      });
      const response = await fetch(`/api/attendance?${params.toString()}`, { cache: "no-store" });
      const value: unknown = await response.json();
      if (!response.ok) throw new Error(responseMessage(value) ?? "Attendance records are unavailable.");
      const parsed = readAttendanceDirectory(value);
      if (!parsed) throw new Error("Attendance records returned an invalid response.");
      setDirectory(parsed);
    } catch (error) {
      setListError(error instanceof Error ? error.message : "Attendance records are unavailable.");
    }
  }, [initialData.pageSize]);

  useEffect(() => {
    void loadDirectory(page, date);
  }, [date, loadDirectory, page]);

  const stopCamera = useCallback(() => {
    cameraAttemptRef.current += 1;
    scannerControlsRef.current?.stop();
    scannerControlsRef.current = null;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setCameraActive(false);
    setCameraStarting(false);
  }, []);

  useEffect(() => () => {
    cameraAttemptRef.current += 1;
    scannerControlsRef.current?.stop();
    streamRef.current?.getTracks().forEach((track) => track.stop());
  }, []);

  const submitCheckIn = useCallback(async (
    endpoint: string,
    payload: { passCode: string } | { memberNumber: string },
  ) => {
    if (scanInFlightRef.current) return;
    scanInFlightRef.current = true;
    setBusy(true);
    setFeedback("");
    setFailed(false);
    stopCamera();
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const value: unknown = await response.json();
      if (!response.ok) throw new Error(responseMessage(value) ?? "Attendance could not be verified.");
      const result = readCheckInResult(value);
      if (!result) throw new Error("Attendance verification returned an invalid response.");
      setFeedback(resultText(result));
      setFailed(!result.eligible);
      if (result.eligible && result.status === "checked_in") {
        setDate(initialData.date);
        setPage(1);
        await loadDirectory(1, initialData.date);
      }
    } catch (error) {
      setFailed(true);
      setFeedback(error instanceof Error ? error.message : "Attendance could not be verified.");
    } finally {
      scanInFlightRef.current = false;
      setBusy(false);
    }
  }, [initialData.date, loadDirectory, stopCamera]);

  async function startCamera() {
    if (!navigator.mediaDevices?.getUserMedia) {
      setFailed(true);
      setFeedback("Camera scanning requires a secure, camera-enabled browser. Use manual member-number lookup instead.");
      return;
    }

    const video = videoRef.current;
    if (!video) {
      setFailed(true);
      setFeedback("The camera preview could not be opened. Use manual member-number lookup.");
      return;
    }

    const attempt = cameraAttemptRef.current + 1;
    cameraAttemptRef.current = attempt;
    setCameraStarting(true);
    setCameraActive(true);
    setFailed(false);
    setFeedback("Requesting camera access…");

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: "environment" } },
      });
      if (attempt !== cameraAttemptRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      streamRef.current = stream;
      video.srcObject = stream;
      await video.play();
      const reader = new BrowserQRCodeReader();
      const controls = await reader.decodeFromVideoElement(video, (result) => {
        const passCode = result?.getText();
        if (passCode && !scanInFlightRef.current) {
          void submitCheckIn("/api/reception/attendance/scan", { passCode });
        }
      });
      if (attempt !== cameraAttemptRef.current) {
        controls.stop();
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      scannerControlsRef.current = controls;
      setCameraStarting(false);
      setFeedback("Camera ready. Hold the member pass inside the frame.");
    } catch (error) {
      if (attempt === cameraAttemptRef.current) {
        stopCamera();
        setFailed(true);
        setFeedback(cameraErrorMessage(error));
      }
    } finally {
      if (attempt === cameraAttemptRef.current) setCameraStarting(false);
    }
  }

  function submitManual(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void submitCheckIn("/api/reception/attendance/manual", {
      memberNumber: memberNumber.trim().toUpperCase(),
    });
  }

  return (
    <div className="attendance-workspace">
      {canCheckIn ? (
        <section className="people-card" aria-labelledby="attendance-checkin-title">
          <p className="dashboard-empty__index">MEMBERSHIP VERIFICATION</p>
          <h2 id="attendance-checkin-title">Check in a member</h2>
          <p>
            Each scan checks the current subscription and records at most one successful check-in
            per member per Africa/Lagos calendar day.
          </p>
          <div className="attendance-entry-grid">
            <div className="attendance-camera">
              <video
                ref={videoRef}
                aria-label="Membership QR scanner camera"
                autoPlay
                muted
                playsInline
                hidden={!cameraActive}
              />
              {cameraActive ? null : <p>Camera preview appears here when scanning starts.</p>}
              <div className="attendance-entry-actions">
                {cameraActive ? (
                  <button className="settings-secondary" type="button" onClick={stopCamera}>
                    Stop camera
                  </button>
                ) : (
                    <button className="settings-save" type="button" disabled={busy || cameraStarting} onClick={() => void startCamera()}>
                    Start QR scanner
                  </button>
                )}
              </div>
            </div>
            <form className="attendance-manual-form" onSubmit={submitManual}>
              <h3>Manual member lookup</h3>
              <p>Use the exact member number when camera scanning is unavailable.</p>
              <label className="people-field">
                Member number
                <input
                  className="auth-input"
                  autoComplete="off"
                  maxLength={24}
                  required
                  value={memberNumber}
                  onChange={(event) => setMemberNumber(event.target.value)}
                />
              </label>
              <button className="settings-save" type="submit" disabled={busy}>
                {busy ? "Checking membership…" : "Verify and check in"}
              </button>
            </form>
          </div>
          {feedback ? (
            <p className={failed ? "settings-feedback settings-feedback--error" : "settings-feedback"} role="status">
              {feedback}
            </p>
          ) : null}
        </section>
      ) : null}

      <section className="people-card" aria-labelledby="attendance-records-title">
        <div className="admin-overview__heading">
          <div>
            <p className="dashboard-empty__index">VERIFIED ENTRIES</p>
            <h2 id="attendance-records-title">Attendance records</h2>
          </div>
          <span className="people-count">{directory.total.toLocaleString("en-NG")} on this day</span>
        </div>
        <div className="attendance-record-filters">
          <label className="people-field">
            Gym day
            <input
              className="auth-input"
              type="date"
              value={date}
              onChange={(event) => {
                if (!event.target.value) return;
                setPage(1);
                setDate(event.target.value);
              }}
            />
          </label>
        </div>
        {listError ? <p className="settings-feedback settings-feedback--error" role="status">{listError}</p> : null}
        {directory.records.length ? (
          <div className="people-table-wrap">
            <table className="people-table">
              <thead>
                <tr>
                  <th scope="col">Member</th>
                  <th scope="col">Plan</th>
                  <th scope="col">Check-in time</th>
                  <th scope="col">Method</th>
                  <th scope="col">Staff account</th>
                </tr>
              </thead>
              <tbody>
                {directory.records.map((record) => (
                  <tr key={record.id}>
                    <td><strong>{record.memberName}</strong><span>{record.memberNumber}</span></td>
                    <td>{record.planName}</td>
                    <td>{formatTime(record.checkedInAt)}</td>
                    <td>{record.source === "qr" ? "QR pass" : "Manual lookup"}</td>
                    <td>{record.checkedInBy}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="people-empty">
            <h3>No attendance records for {date}.</h3>
            <p>Only successful server-verified check-ins appear in this list.</p>
          </div>
        )}
        <div className="people-pagination">
          <button
            className="settings-secondary"
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((current) => Math.max(1, current - 1))}
          >
            Previous
          </button>
          <span>Page {directory.page}</span>
          <button
            className="settings-secondary"
            type="button"
            disabled={page * directory.pageSize >= directory.total}
            onClick={() => setPage((current) => current + 1)}
          >
            Next
          </button>
        </div>
      </section>
    </div>
  );
}
