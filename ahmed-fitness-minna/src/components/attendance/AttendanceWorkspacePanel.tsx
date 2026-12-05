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

type EntryMode = "scan" | "manual";
type FeedbackTone = "info" | "success" | "error";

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

function formatDay(value: string): string {
  const [year, month, day] = value.split("-").map(Number);
  if (!year || !month || !day) return value;
  return new Intl.DateTimeFormat("en-NG", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "Africa/Lagos",
  }).format(new Date(Date.UTC(year, month - 1, day)));
}

function initials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("");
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
  const [mode, setMode] = useState<EntryMode>("scan");
  const [feedback, setFeedback] = useState("");
  const [feedbackTone, setFeedbackTone] = useState<FeedbackTone>("info");
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraStarting, setCameraStarting] = useState(false);
  const [listError, setListError] = useState("");
  const [listLoading, setListLoading] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scannerControlsRef = useRef<IScannerControls | null>(null);
  const cameraAttemptRef = useRef(0);
  const scanInFlightRef = useRef(false);

  const loadDirectory = useCallback(async (requestedPage: number, requestedDate: string) => {
    setListError("");
    setListLoading(true);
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
    } finally {
      setListLoading(false);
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
      setFeedbackTone(result.eligible ? "success" : "error");
      if (result.eligible && result.status === "checked_in") {
        setDate(initialData.date);
        setPage(1);
        setMemberNumber("");
        await loadDirectory(1, initialData.date);
      }
    } catch (error) {
      setFailed(true);
      setFeedbackTone("error");
      setFeedback(error instanceof Error ? error.message : "Attendance could not be verified.");
    } finally {
      scanInFlightRef.current = false;
      setBusy(false);
    }
  }, [initialData.date, loadDirectory, stopCamera]);

  async function startCamera() {
    if (!navigator.mediaDevices?.getUserMedia) {
      setFailed(true);
      setFeedbackTone("error");
      setFeedback("Camera scanning requires a secure, camera-enabled browser. Use manual member-number lookup instead.");
      return;
    }

    const video = videoRef.current;
    if (!video) {
      setFailed(true);
      setFeedbackTone("error");
      setFeedback("The camera preview could not be opened. Use manual member-number lookup.");
      return;
    }

    const attempt = cameraAttemptRef.current + 1;
    cameraAttemptRef.current = attempt;
    setCameraStarting(true);
    setCameraActive(true);
    setFailed(false);
    setFeedbackTone("info");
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
      setFeedbackTone("success");
      setFeedback("Camera ready. Hold the member pass inside the frame.");
    } catch (error) {
      if (attempt === cameraAttemptRef.current) {
        stopCamera();
        setFailed(true);
        setFeedbackTone("error");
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

  function selectMode(next: EntryMode) {
    if (next === mode) return;
    if (next === "manual") stopCamera();
    setMode(next);
    setFailed(false);
    setFeedback("");
  }

  const latestRecord = directory.records[0] ?? null;
  const isToday = directory.date === initialData.date;

  return (
    <div className="reception-dashboard">
      <section className="reception-summary" aria-label="Attendance summary">
        <article className="reception-summary__card reception-summary__card--primary">
          <span className="reception-summary__icon" aria-hidden="true"><ReceptionIcon name="ticket" /></span>
          <div>
            <p>{isToday ? "Checked in today" : `Checked in ${formatDay(directory.date)}`}</p>
            <strong>{directory.total.toLocaleString("en-NG")}</strong>
            <small>Server-verified entries</small>
          </div>
        </article>
        <article className="reception-summary__card">
          <span className="reception-summary__icon" aria-hidden="true"><ReceptionIcon name="clock" /></span>
          <div>
            <p>Latest check-in</p>
            <strong>{latestRecord ? latestRecord.memberName : "No entries yet"}</strong>
            <small>
              {latestRecord
                ? `${latestRecord.memberNumber} · ${formatTime(latestRecord.checkedInAt)}`
                : "Successful entries appear here"}
            </small>
          </div>
        </article>
        <article className="reception-summary__card">
          <span className="reception-summary__icon" aria-hidden="true"><ReceptionIcon name="shield" /></span>
          <div>
            <p>Verification</p>
            <strong>Live subscription check</strong>
            <small>One successful entry per member per day</small>
          </div>
        </article>
      </section>

      {canCheckIn ? (
        <section className="reception-checkin" aria-labelledby="attendance-checkin-title">
          <div className="reception-checkin__heading">
            <div>
              <p className="role-kicker">MEMBERSHIP VERIFICATION</p>
              <h2 id="attendance-checkin-title">Check in a member</h2>
              <p>Scan a membership pass or look up the exact member number. Eligibility is verified by the server.</p>
            </div>
            <span className="reception-live-badge">
              <span aria-hidden="true" />
              Live verification
            </span>
          </div>

          <div className="reception-mode-switch" role="tablist" aria-label="Check-in method">
            <button
              id="reception-tab-scan"
              type="button"
              role="tab"
              aria-selected={mode === "scan"}
              aria-controls="reception-panel-scan"
              className={mode === "scan" ? "is-active" : ""}
              onClick={() => selectMode("scan")}
            >
              <ReceptionIcon name="qr" />
              Scan pass
            </button>
            <button
              id="reception-tab-manual"
              type="button"
              role="tab"
              aria-selected={mode === "manual"}
              aria-controls="reception-panel-manual"
              className={mode === "manual" ? "is-active" : ""}
              onClick={() => selectMode("manual")}
            >
              <ReceptionIcon name="keypad" />
              Manual lookup
            </button>
          </div>

          {mode === "scan" ? (
            <div
              className="reception-scan-panel"
              id="reception-panel-scan"
              role="tabpanel"
              aria-labelledby="reception-tab-scan"
            >
              <div className={`reception-camera${cameraActive ? " is-active" : ""}`}>
                <video
                  ref={videoRef}
                  aria-label="Membership QR scanner camera"
                  autoPlay
                  muted
                  playsInline
                  hidden={!cameraActive}
                />
                {cameraActive ? (
                  <>
                    <span className="reception-camera__frame" aria-hidden="true" />
                    <span className="reception-camera__status">
                      <span aria-hidden="true" />
                      {cameraStarting ? "Starting camera…" : "Scanning for a membership pass"}
                    </span>
                  </>
                ) : (
                  <div className="reception-camera__idle">
                    <span className="reception-camera__idle-icon" aria-hidden="true"><ReceptionIcon name="qr" /></span>
                    <strong>Ready to scan</strong>
                    <p>Start the camera and hold the member’s QR pass inside the frame.</p>
                  </div>
                )}
              </div>
              <div className="reception-scan-panel__actions">
                {cameraActive ? (
                  <button className="role-button role-button--secondary" type="button" onClick={stopCamera}>
                    Stop camera
                  </button>
                ) : (
                  <button
                    className="role-button role-button--primary"
                    type="button"
                    disabled={busy || cameraStarting}
                    onClick={() => void startCamera()}
                  >
                    <ReceptionIcon name="camera" />
                    {cameraStarting ? "Starting camera…" : "Start QR scanner"}
                  </button>
                )}
                <p>Camera access is requested only when you start scanning.</p>
              </div>
            </div>
          ) : (
            <div
              className="reception-manual-panel"
              id="reception-panel-manual"
              role="tabpanel"
              aria-labelledby="reception-tab-manual"
            >
              <form onSubmit={submitManual}>
                <label className="reception-field">
                  <span>Member number</span>
                  <input
                    className="reception-input"
                    autoComplete="off"
                    autoCapitalize="characters"
                    spellCheck={false}
                    maxLength={24}
                    required
                    placeholder="AF-000123"
                    value={memberNumber}
                    onChange={(event) => setMemberNumber(event.target.value)}
                  />
                  <small>Use the exact member number printed on the member record.</small>
                </label>
                <button className="role-button role-button--primary" type="submit" disabled={busy}>
                  {busy ? "Checking membership…" : "Verify and check in"}
                </button>
              </form>
            </div>
          )}

          {feedback ? (
            <div
              className={`reception-feedback is-${feedbackTone}`}
              role={failed ? "alert" : "status"}
            >
              <span className="reception-feedback__icon" aria-hidden="true">
                {failed ? "!" : feedbackTone === "success" ? "✓" : "i"}
              </span>
              <p>{feedback}</p>
              <button type="button" aria-label="Dismiss message" onClick={() => setFeedback("")}>
                ×
              </button>
            </div>
          ) : null}
        </section>
      ) : null}

      <section className="reception-records" aria-labelledby="attendance-records-title" aria-busy={listLoading}>
        <div className="reception-records__heading">
          <div>
            <p className="role-kicker">VERIFIED ENTRIES</p>
            <h2 id="attendance-records-title">Attendance records</h2>
            <p>Successful check-ins with staff attribution and verification method.</p>
          </div>
          <div className="reception-records__tools">
            <span className="reception-records__count">{directory.total.toLocaleString("en-NG")} on this day</span>
            <label className="reception-date-field">
              <span>Gym day</span>
              <input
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
        </div>

        {listError ? (
          <div className="reception-feedback is-error" role="alert">
            <span className="reception-feedback__icon" aria-hidden="true">!</span>
            <p>{listError}</p>
            <button type="button" onClick={() => void loadDirectory(page, date)}>Retry</button>
          </div>
        ) : null}

        {listLoading ? (
          <p className="reception-records__loading" role="status">Updating records…</p>
        ) : null}

        {directory.records.length ? (
          <div className="reception-table-wrap">
            <table className="reception-table">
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
                    <td data-label="Member">
                      <span className="reception-member-cell">
                        <span className="reception-member-cell__avatar" aria-hidden="true">
                          {initials(record.memberName)}
                        </span>
                        <span>
                          <strong>{record.memberName}</strong>
                          <small>{record.memberNumber}</small>
                        </span>
                      </span>
                    </td>
                    <td data-label="Plan">{record.planName}</td>
                    <td data-label="Check-in time">
                      <time dateTime={record.checkedInAt}>{formatTime(record.checkedInAt)}</time>
                    </td>
                    <td data-label="Method">
                      <span className={`reception-source is-${record.source}`}>
                        {record.source === "qr" ? "QR pass" : "Manual lookup"}
                      </span>
                    </td>
                    <td data-label="Staff account">{record.checkedInBy}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="reception-empty">
            <span className="reception-empty__icon" aria-hidden="true"><ReceptionIcon name="ticket" /></span>
            <h3>No attendance records for {formatDay(date)}</h3>
            <p>Only successful server-verified check-ins appear in this list.</p>
          </div>
        )}

        <div className="reception-pagination">
          <button
            className="role-button role-button--secondary"
            type="button"
            disabled={page <= 1 || listLoading}
            onClick={() => setPage((current) => Math.max(1, current - 1))}
          >
            Previous
          </button>
          <span>Page {directory.page}</span>
          <button
            className="role-button role-button--secondary"
            type="button"
            disabled={page * directory.pageSize >= directory.total || listLoading}
            onClick={() => setPage((current) => current + 1)}
          >
            Next
          </button>
        </div>
      </section>
    </div>
  );
}

function ReceptionIcon({ name }: { name: "ticket" | "clock" | "shield" | "qr" | "keypad" | "camera" }) {
  return (
    <svg
      aria-hidden="true"
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {name === "ticket" ? (
        <><path d="M4 7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v2a2 2 0 0 0 0 6v2a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-2a2 2 0 0 0 0-6Z" /><path d="M13 5v14M9 9h.01M9 15h.01" /></>
      ) : name === "clock" ? (
        <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>
      ) : name === "shield" ? (
        <><path d="M12 3 4.5 6v5.5c0 4.4 3.1 7.7 7.5 9.5 4.4-1.8 7.5-5.1 7.5-9.5V6Z" /><path d="m9 12 2 2 4-4" /></>
      ) : name === "qr" ? (
        <><path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h3v3h-3zM19 14h2M19 18v3M14 21h2" /></>
      ) : name === "keypad" ? (
        <><rect x="4" y="3" width="16" height="18" rx="2" /><path d="M8 7h.01M12 7h.01M16 7h.01M8 12h.01M12 12h.01M16 12h.01M8 17h.01M12 17h.01M16 17h.01" /></>
      ) : (
        <><path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3" /><circle cx="12" cy="12" r="3" /></>
      )}
    </svg>
  );
}
