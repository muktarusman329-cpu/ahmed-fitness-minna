"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import {
  ClockIcon,
  CloseIcon,
  KeypadIcon,
  QrCodeIcon,
  ScanIcon,
  ShieldCheckIcon,
  StatusIcon,
  TicketIcon,
} from "@/components/ui/Icons";
import type { IScannerControls } from "@zxing/browser";
import type {
  AttendanceCheckInResult,
  AttendanceDirectory,
} from "@/server/attendance-service";
import { useToast, type ToastVariant } from "@/components/ui/ToastProvider";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Field } from "@/components/ui/Field";
import { Table } from "@/components/ui/Table";
import { Tabs } from "@/components/ui/Tabs";
import { TextInput } from "@/components/ui/TextInput";

type Props = {
  initialData: AttendanceDirectory;
  canCheckIn: boolean;
  /**
   * The reception desk has one job, so it gets one screen: the scanner keeps the
   * visual priority and the day's entries stay a short list. The full records
   * table is still used wherever someone is reviewing attendance rather than
   * checking members in, so the shape is chosen by the page instead of being
   * inferred from a permission.
   */
  compact?: boolean;
  /**
   * Whether the records table announces itself. The reception desk runs several panels on one
   * screen, so the section needs its own heading; the admin attendance page is only this panel,
   * and its page title already reads "Attendance records", so a second copy of that sentence sits
   * directly under it. Hiding the block keeps the section named through `aria-label` instead.
   */
  recordsHeading?: boolean;
};

type EntryMode = "scan" | "manual";
type FeedbackTone = "info" | "success" | "warning" | "error";

export type AttendanceToast = {
  title: string;
  description?: string;
  variant: ToastVariant;
  duration: number;
};

// The decoder is only needed once a desk opens the camera; loading it on demand
// keeps ~100 kB of barcode work out of the route's initial JavaScript.
let scannerModule: Promise<typeof import("@zxing/browser")> | null = null;
function loadScannerModule() {
  scannerModule ??= import("@zxing/browser");
  return scannerModule;
}

// Denial reasons are verdicts about a member's standing, not scanner faults, so
// the recoverable states (expired, suspended, cancelled, not started) warn while
// unreadable or unknown passes report an error.
const DENIAL_TOASTS: Record<string, { title: string; description: string; variant: ToastVariant }> = {
  account_suspended: { title: "Account suspended", description: "This account cannot check in.", variant: "error" },
  access_restriction: { title: "Access restricted", description: "This plan does not allow access here right now.", variant: "warning" },
  cancelled: { title: "Membership cancelled", description: "Renewal is required before check-in.", variant: "warning" },
  expired: { title: "Membership expired", description: "Ask the member to renew.", variant: "warning" },
  member_not_found: { title: "Member not found", description: "No member profile matches this pass.", variant: "error" },
  not_found: { title: "No valid membership", description: "This pass has no active membership.", variant: "error" },
  not_started: { title: "Membership not started", description: "Access begins on the plan start date.", variant: "warning" },
  suspended: { title: "Membership suspended", description: "The membership must be reactivated.", variant: "warning" },
};

export function checkInToast(result: AttendanceCheckInResult): AttendanceToast {
  if (!result.eligible) {
    const mapped = DENIAL_TOASTS[result.reason] ?? {
      title: "Check-in denied",
      description: "This member is not eligible right now.",
      variant: "warning" as ToastVariant,
    };
    return {
      title: mapped.title,
      description: result.member ? `${result.member.memberNumber} · ${mapped.description}` : mapped.description,
      variant: mapped.variant,
      duration: mapped.variant === "error" ? 6500 : 5200,
    };
  }
  const identity = `${result.member.fullName} · ${result.member.memberNumber}`;
  if (result.status === "already_checked_in") {
    return { title: "Already checked in today", description: identity, variant: "warning", duration: 4200 };
  }
  return { title: "Checked in", description: identity, variant: "success", duration: 3600 };
}

export function checkInFailureToast(message: string): AttendanceToast {
  return { title: "Check-in failed", description: message, variant: "error", duration: 6500 };
}

export function scannerFailureToast(message: string): AttendanceToast {
  return { title: "Scanner unavailable", description: message, variant: "error", duration: 6500 };
}

/*
 * A pass held in front of the camera is decoded many times a second, and the same
 * member often lingers in frame after a good scan. One accepted scan therefore
 * pauses the reader briefly, and a pass that was just decided is ignored for
 * longer so waving the same screen twice still records one entry.
 */
export const SCAN_HOLD_MS = 1400;
export const SCAN_DUPLICATE_MS = 30_000;

/**
 * Every answer that is not a confirmed server verdict is replaced here rather than
 * repeated: the API's own sentences are already counter-friendly, but an HTML
 * error page, a proxy fault, a database message or a status code never is. Nothing
 * in this list claims a record was written, because a failure wrote none.
 */
export function deskFailureMessage(status: number, message: string | null): string {
  if (status === 401) {
    return "Your session has ended. Sign in again to keep recording attendance.";
  }
  if (status === 403) {
    if (message?.includes("email")) {
      return "This account needs its email address confirmed before it can record attendance.";
    }
    if (message?.includes("multi-factor")) {
      return "This account needs its security setup completed before it can record attendance.";
    }
    return "This account can no longer record attendance. Ask the gym owner to check your access.";
  }
  if (status === 429) {
    return "That is more than one check-in a moment. Wait a few seconds and try again.";
  }
  if (status === 400) {
    return message?.includes("member number")
      ? "That member number does not look right. Check it and try again."
      : "That code could not be read as a membership pass. Ask the member to open their digital pass.";
  }
  if (status === 404) {
    return "That pass was not recognised. Ask the member for a current pass, or check the member number.";
  }
  if (status === 413) {
    return "That pass was too long to send. Try again, or use manual member-number lookup.";
  }
  if (status === 503) {
    return "We could not verify the membership just now. Nothing was recorded. Try again in a moment.";
  }
  return "The check-in was not recorded. Scan again, or use manual member-number lookup.";
}


/** A request that never reached the server wrote nothing, so say exactly that. */
export function connectionFailureMessage(offline: boolean): string {
  return offline
    ? "This device is offline. Nothing was recorded — reconnect and scan again."
    : "We could not reach the gym’s records. Nothing was recorded. Check the connection and try again.";
}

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

/**
 * What the desk reads out to the member. Each line states the verdict and the
 * next step, because "not eligible" alone leaves someone holding a phone at a
 * counter with nothing to do. Membership-state verdicts are phrased about the
 * person the pass identified, so the receptionist never hears a bare code.
 */
const MEMBERSHIP_DENIAL_LINES: Record<string, string> = {
  account_suspended: "{member}’s account is suspended, so they cannot check in today.",
  access_restriction: "{member}’s membership does not allow access here right now.",
  cancelled: "{member}’s membership has been cancelled. Ask them to renew at the desk.",
  expired: "{member}’s membership has expired. Ask them to renew at the desk.",
  not_started: "{member}’s membership has not started yet.",
  suspended: "{member}’s membership is suspended. It must be reactivated before check-in.",
};

const PASS_DENIAL_LINES: Record<string, string> = {
  member_not_found: "No member profile was found for this pass.",
  not_found: "No valid membership was found for this pass.",
};

export function resultText(result: AttendanceCheckInResult): string {
  if (!result.eligible) {
    const named = result.member ? MEMBERSHIP_DENIAL_LINES[result.reason] : undefined;
    if (named) return named.replace("{member}", result.member!.fullName);
    return PASS_DENIAL_LINES[result.reason] ?? "Access is not eligible for this member.";
  }
  if (result.status === "already_checked_in") {
    return `${result.member.fullName} is already checked in for today.`;
  }
  return `${result.member.fullName} checked in successfully.`;
}

/**
 * The in-panel tone follows the same rule as the toast: a membership someone can
 * renew warns, a pass that cannot be trusted errors, and only a written record
 * succeeds.
 */
export function resultTone(result: AttendanceCheckInResult): FeedbackTone {
  if (result.eligible) {
    return result.status === "checked_in" ? "success" : "warning";
  }
  return DENIAL_TOASTS[result.reason]?.variant === "warning" ? "warning" : "error";
}


function formatTime(value: string): string {
  return new Intl.DateTimeFormat("en-NG", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Africa/Lagos",
  }).format(new Date(value));
}

function formatClock(value: string): string {
  return new Intl.DateTimeFormat("en-NG", {
    hour: "numeric",
    minute: "2-digit",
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

export function cameraErrorMessage(error: unknown): string {
  if (error instanceof DOMException) {
    if (error.name === "NotAllowedError" || error.name === "PermissionDeniedError") {
      return "The camera is blocked for this browser. Allow camera access in the address bar, then start the scanner again.";
    }
    if (error.name === "NotReadableError" || error.name === "TrackStartError") {
      return "Another app is using the camera. Close it, then start the scanner again.";
    }
    if (error.name === "OverconstrainedError") {
      return "This camera cannot be used for scanning. Use manual member-number lookup instead.";
    }
    if (error.name === "NotFoundError" || error.name === "DevicesNotFoundError") {
      return "No camera was found on this device. Use manual member-number lookup instead.";
    }
    if (error.name === "SecurityError") {
      return "This browser blocks the camera on this connection. Use manual member-number lookup instead.";
    }
  }
  return "The camera could not be opened. Use manual member-number lookup instead.";
}

/** The camera can be present but unusable; the desk is told which one it is. */
const CAMERA_FAULT_MESSAGE =
  "The camera stopped working. Start the scanner again, or use manual member-number lookup.";

/** Shared by the manual field's hint and its control's `aria-describedby` wiring. */
const MANUAL_MEMBER_HINT =
  "For the moments the camera cannot be used. Use the exact member number on the member record; only the day’s check-in is recorded.";


export function AttendanceWorkspacePanel({ initialData, canCheckIn, compact = false, recordsHeading = true }: Props) {
  const { showToast } = useToast();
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
  const [cameraFault, setCameraFault] = useState(false);
  const [listError, setListError] = useState("");
  const [listLoading, setListLoading] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scannerControlsRef = useRef<IScannerControls | null>(null);
  const cameraAttemptRef = useRef(0);
  const scanInFlightRef = useRef(false);
  const holdUntilRef = useRef(0);
  const lastPassRef = useRef<{ code: string; at: number } | null>(null);

  const loadDirectory = useCallback(async (
    requestedPage: number,
    requestedDate: string,
    announce = false,
  ) => {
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
      const message = error instanceof Error ? error.message : "Attendance records are unavailable.";
      setListError(message);
      // Only a refresh that follows a verification is announced: the routine
      // page and date loads already report themselves inside the records panel.
      if (announce) {
        showToast({
          title: "Attendance list is out of date",
          description: `${message} Retry the list to confirm this entry.`,
          variant: "warning",
          duration: 6500,
        });
      }
    } finally {
      setListLoading(false);
    }
  }, [initialData.pageSize, showToast]);

  useEffect(() => {
    void loadDirectory(page, date);
  }, [date, loadDirectory, page]);

  // A reception desk opens the scanner within seconds, so warm the decoder while
  // the page is idle. The camera itself still requires an explicit click.
  useEffect(() => {
    if (!canCheckIn) return;
    const prefetch = () => {
      void loadScannerModule();
    };
    if (typeof window.requestIdleCallback === "function") {
      const idle = window.requestIdleCallback(prefetch, { timeout: 3500 });
      return () => window.cancelIdleCallback(idle);
    }
    const timer = window.setTimeout(prefetch, 1500);
    return () => window.clearTimeout(timer);
  }, [canCheckIn]);

  const stopCamera = useCallback(() => {
    cameraAttemptRef.current += 1;
    scannerControlsRef.current?.stop();
    scannerControlsRef.current = null;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    holdUntilRef.current = 0;
    lastPassRef.current = null;
    setCameraActive(false);
    setCameraStarting(false);
    setCameraFault(false);
  }, []);

  useEffect(() => () => {
    cameraAttemptRef.current += 1;
    scannerControlsRef.current?.stop();
    streamRef.current?.getTracks().forEach((track) => track.stop());
  }, []);

  /*
   * Every exit from this function leaves the desk ready for the next member: the
   * camera keeps running, the reader resumes after a short hold, and a failed
   * attempt says plainly that nothing was recorded rather than pretending the
   * scanner needs restarting.
   */
  const submitCheckIn = useCallback(async (
    endpoint: string,
    payload: { passCode: string } | { memberNumber: string },
  ) => {
    if (scanInFlightRef.current) return;
    scanInFlightRef.current = true;
    const isQrPass = "passCode" in payload;
    if (isQrPass) lastPassRef.current = { code: payload.passCode, at: Date.now() };
    setBusy(true);
    setFeedback("");
    setFailed(false);
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const value: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(deskFailureMessage(response.status, responseMessage(value)));
      }
      const result = readCheckInResult(value);
      if (!result) {
        throw new Error("The check-in result could not be read. Nothing was recorded. Scan again.");
      }
      setFeedback(resultText(result));
      setFailed(!result.eligible);
      setFeedbackTone(resultTone(result));
      showToast(checkInToast(result));
      if (result.eligible && result.status === "checked_in") {
        setDate(initialData.date);
        setPage(1);
        setMemberNumber("");
        await loadDirectory(1, initialData.date, true);
      }
    } catch (error) {
      setFailed(true);
      setFeedbackTone("error");
      const offline = typeof navigator !== "undefined" && navigator.onLine === false;
      const message = error instanceof TypeError
        ? connectionFailureMessage(offline)
        : error instanceof Error && error.message
          ? error.message
          : "The check-in was not recorded. Scan again, or use manual member-number lookup.";
      if (message.includes("session has ended")) {
        // A dead session cannot verify anything, so stop the camera instead of
        // letting the desk scan into a session that will never answer.
        stopCamera();
      }
      setFeedback(message);
      showToast(checkInFailureToast(message));
    } finally {
      holdUntilRef.current = Date.now() + SCAN_HOLD_MS;
      scanInFlightRef.current = false;
      setBusy(false);
    }
  }, [initialData.date, loadDirectory, showToast, stopCamera]);

  async function startCamera() {
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraFault(true);
      setFailed(true);
      setFeedbackTone("error");
      const message = "This browser cannot open a camera for scanning. Use manual member-number lookup instead.";
      setFeedback(message);
      showToast(scannerFailureToast(message));
      return;
    }

    const video = videoRef.current;
    if (!video) {
      setCameraFault(true);
      setFailed(true);
      setFeedbackTone("error");
      const message = "The camera preview could not be opened. Use manual member-number lookup.";
      setFeedback(message);
      showToast(scannerFailureToast(message));
      return;
    }

    const attempt = cameraAttemptRef.current + 1;
    cameraAttemptRef.current = attempt;
    setCameraFault(false);
    setCameraStarting(true);
    setCameraActive(true);
    setFailed(false);
    setFeedbackTone("info");
    setFeedback("Waiting for camera permission…");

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
      /*
       * A camera can be unplugged or taken by another app halfway through a
       * shift, and that ends the track without throwing. Watching the track means
       * the desk is told the scanner stopped, rather than staring at a frozen
       * frame while members queue.
       */
      stream.getVideoTracks().forEach((track) => {
        track.addEventListener("ended", () => {
          if (attempt !== cameraAttemptRef.current) return;
          stopCamera();
          setCameraFault(true);
          setFailed(true);
          setFeedbackTone("error");
          setFeedback(CAMERA_FAULT_MESSAGE);
          showToast(scannerFailureToast(CAMERA_FAULT_MESSAGE));
        });
      });
      const { BrowserQRCodeReader } = await loadScannerModule();
      const reader = new BrowserQRCodeReader();
      const controls = await reader.decodeFromVideoElement(video, (result) => {
        const passCode = result?.getText();
        if (!passCode || scanInFlightRef.current) return;
        const now = Date.now();
        if (now < holdUntilRef.current) return;
        const last = lastPassRef.current;
        if (last && last.code === passCode && now - last.at < SCAN_DUPLICATE_MS) {
          // This pass was already decided; the first scan owns the record.
          holdUntilRef.current = now + SCAN_HOLD_MS;
          return;
        }
        void submitCheckIn("/api/reception/attendance/scan", { passCode });
      });
      if (attempt !== cameraAttemptRef.current) {
        controls.stop();
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      scannerControlsRef.current = controls;
      holdUntilRef.current = 0;
      lastPassRef.current = null;
      setCameraStarting(false);
      setFeedbackTone("success");
      setFeedback("Camera ready. Position the member’s QR code inside the scanning frame.");
    } catch (error) {
      if (attempt === cameraAttemptRef.current) {
        stopCamera();
        setCameraFault(true);
        setFailed(true);
        setFeedbackTone("error");
        const message = cameraErrorMessage(error);
        setFeedback(message);
        showToast(scannerFailureToast(message));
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
  const cameraProcessing = cameraActive && busy;
  const cameraStatus = cameraStarting
    ? "Starting camera"
    : cameraProcessing
      ? "Checking membership"
      : cameraActive
        ? "Scanning"
        : cameraFault
          ? "Camera unavailable"
          : "Camera off";
  const recentRecords = directory.records.slice(0, compact ? 7 : 4);

  const scanPanel = (
    <div className="reception-scan-panel">
      <div
        className={`reception-camera${cameraActive ? " is-active" : ""}`}
        data-camera={cameraFault && !cameraActive ? "unavailable" : cameraProcessing ? "processing" : cameraActive ? "scanning" : "idle"}
      >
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
              {cameraStarting
                ? "Starting camera…"
                : cameraProcessing
                  ? "Checking the membership…"
                  : "Scanning for a membership pass"}
            </span>
            <p className="reception-camera__instruction">
              Position the member’s QR code inside the scanning frame.
            </p>
          </>
        ) : (
          <div className="reception-camera__idle">
            <span className="reception-camera__idle-icon" aria-hidden="true"><ReceptionIcon name="qr" /></span>
            <strong>{cameraFault ? "Scanner unavailable" : "Ready to scan"}</strong>
            <p>
              {cameraFault
                ? "Start the scanner again, or use manual member-number lookup."
                : "Start the scanner, then position the member's QR code inside the scanning frame."}
            </p>
          </div>
        )}
      </div>
      <div className="reception-scan-panel__actions">
        {cameraActive ? (
          <Button variant="secondary" onClick={stopCamera}>
            Stop scanner
          </Button>
        ) : (
          <Button
            loading={cameraStarting}
            disabled={busy}
            onClick={() => void startCamera()}
            icon={<ReceptionIcon name="camera" />}
          >
            Start scanner
          </Button>
        )}
        <p>
          The camera only starts when you press Start, and it stays ready for the next member after
          each scan.
        </p>
      </div>
    </div>
  );

  const manualPanel = (
    <div className="reception-manual-panel">
      <form onSubmit={submitManual}>
        <Field
          id="reception-member-number"
          label="Member number"
          className="reception-field"
          hint={MANUAL_MEMBER_HINT}
        >
          <TextInput
            id="reception-member-number"
            className="reception-input"
            hint={MANUAL_MEMBER_HINT}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            maxLength={24}
            required
            placeholder="AF-000123"
            value={memberNumber}
            onChange={(event) => setMemberNumber(event.target.value)}
          />
        </Field>
        <Button type="submit" loading={busy}>
          Verify and check in
        </Button>
      </form>
    </div>
  );

  const modeSwitch = (
    <Tabs
      ariaLabel="Check-in method"
      className="reception-mode-switch__wrap"
      tabsClassName="reception-mode-switch"
      tabClassName=""
      activeClassName="is-active"
      idPrefix="reception"
      value={mode}
      onChange={(id) => selectMode(id === "manual" ? "manual" : "scan")}
      tabs={[
        { id: "scan", label: (<><ReceptionIcon name="qr" />Scan pass</>), content: scanPanel },
        { id: "manual", label: (<><ReceptionIcon name="keypad" />Manual lookup</>), content: manualPanel },
      ]}
    />
  );

  const feedbackPanel = feedback ? (
    <div
      className={`reception-feedback is-${feedbackTone}`}
      role={failed ? "alert" : "status"}
    >
      <span className="reception-feedback__icon" aria-hidden="true">
        <StatusIcon tone={failed ? "error" : feedbackTone} size="micro" />
      </span>
      <p>{feedback}</p>
      <Button variant="link" type="button" aria-label="Dismiss message" onClick={() => setFeedback("")}>
        <CloseIcon size="micro" />
      </Button>
    </div>
  ) : null;

  if (compact) {
    return (
      <div className="reception-desk">
        <section
          className="reception-checkin reception-checkin--desk"
          aria-labelledby="attendance-checkin-title"
        >
          <div className="reception-checkin__heading">
            <div>
              <p className="role-kicker">MEMBER CHECK-IN</p>
              <h2 id="attendance-checkin-title">Scan a member’s pass</h2>
              <p>The gym’s records decide whether the member may enter. Hold each pass up once.</p>
            </div>
            <span className={`reception-live-badge is-${cameraStatus.toLowerCase().replace(/\s+/g, "-")}`} role="status">
              <span aria-hidden="true" />
              {cameraStatus}
            </span>
          </div>

          {modeSwitch}
          {feedbackPanel}
        </section>

        <section
          className="reception-activity"
          aria-labelledby="attendance-activity-title"
          aria-busy={listLoading}
        >
          <div className="reception-activity__heading">
            <h2 id="attendance-activity-title">
              {isToday ? "Checked in today" : `Checked in ${formatDay(directory.date)}`}
            </h2>
            <span className="reception-activity__count">
              {directory.total.toLocaleString("en-NG")} member{directory.total === 1 ? "" : "s"}
            </span>
          </div>
          {listError ? (
            <p className="reception-activity__error" role="alert">
              {listError}{" "}
              <Button variant="link" type="button" onClick={() => void loadDirectory(page, date, true)}>
                Retry
              </Button>
            </p>
          ) : null}
          {recentRecords.length ? (
            <ul className="reception-activity__list">
              {recentRecords.map((record) => (
                <li key={record.id}>
                  <span className="reception-activity__avatar" aria-hidden="true">
                    {initials(record.memberName)}
                  </span>
                  <span className="reception-activity__who">
                    <strong>{record.memberName}</strong>
                    <small>{record.memberNumber}</small>
                  </span>
                  <time dateTime={record.checkedInAt}>{formatClock(record.checkedInAt)}</time>
                  <span className={`reception-source is-${record.source}`}>
                    {record.source === "qr" ? "QR pass" : "Manual"}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="reception-activity__empty">
              {listLoading ? "Updating…" : "No member has checked in on this day yet."}
            </p>
          )}
        </section>
      </div>
    );
  }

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

          {modeSwitch}
          {feedbackPanel}
        </section>
      ) : null}

      <section
        className="reception-records"
        aria-label={recordsHeading ? undefined : "Attendance records"}
        aria-labelledby={recordsHeading ? "attendance-records-title" : undefined}
        aria-busy={listLoading}
      >
        <div className="reception-records__heading">
          {recordsHeading ? (
            <div>
              <p className="role-kicker">VERIFIED ENTRIES</p>
              <h2 id="attendance-records-title">Attendance records</h2>
              <p>Successful check-ins with staff attribution and verification method.</p>
            </div>
          ) : null}
          <div className="reception-records__tools">
            <span className="reception-records__count">{directory.total.toLocaleString("en-NG")} on this day</span>
            <Field id="reception-gym-day" label="Gym day" className="reception-date-field">
              <TextInput
                id="reception-gym-day"
                type="date"
                value={date}
                onChange={(event) => {
                  if (!event.target.value) return;
                  setPage(1);
                  setDate(event.target.value);
                }}
              />
            </Field>
          </div>
        </div>

        {listError ? (
          <div className="reception-feedback is-error" role="alert">
            <span className="reception-feedback__icon" aria-hidden="true"><StatusIcon tone="error" size="micro" /></span>
            <p>{listError}</p>
            <Button variant="link" type="button" onClick={() => void loadDirectory(page, date, true)}>
              Retry
            </Button>
          </div>
        ) : null}

        {listLoading ? (
          <p className="reception-records__loading" role="status">Updating records…</p>
        ) : null}

        {directory.records.length ? (
          <Table variant="reception" label="Attendance records">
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
          </Table>
        ) : (
          <EmptyState
            align="center"
            headingLevel={3}
            icon={<ReceptionIcon name="ticket" />}
            title={`No attendance records for ${formatDay(date)}`}
            body="Only successful server-verified check-ins appear in this list."
          />
        )}

        <div className="reception-pagination">
          <Button
            variant="secondary"
            disabled={page <= 1 || listLoading}
            onClick={() => setPage((current) => Math.max(1, current - 1))}
          >
            Previous
          </Button>
          <span>Page {directory.page}</span>
          <Button
            variant="secondary"
            disabled={page * directory.pageSize >= directory.total || listLoading}
            onClick={() => setPage((current) => current + 1)}
          >
            Next
          </Button>
        </div>
      </section>
    </div>
  );
}

const RECEPTION_ICONS = {
  ticket: TicketIcon,
  clock: ClockIcon,
  shield: ShieldCheckIcon,
  qr: QrCodeIcon,
  keypad: KeypadIcon,
  camera: ScanIcon,
} as const;

function ReceptionIcon({ name }: { name: keyof typeof RECEPTION_ICONS }) {
  const Icon = RECEPTION_ICONS[name];
  return <Icon size="nav" />;
}
