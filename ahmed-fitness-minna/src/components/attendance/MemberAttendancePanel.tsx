"use client";

import { useEffect, useState } from "react";
import { ClockIcon, QrCodeIcon } from "@/components/ui/Icons";
import { QRCodeSVG } from "qrcode.react";
import type { AttendanceHistoryEntry } from "@/server/attendance-service";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Feedback } from "@/components/ui/Feedback";
import { Table } from "@/components/ui/Table";
import { useToast } from "@/components/ui/ToastProvider";

type Props = { initialHistory: AttendanceHistoryEntry[] };

function responseMessage(value: unknown): string | null {
  if (
    typeof value === "object" &&
    value !== null &&
    "message" in value &&
    typeof value.message === "string"
  ) {
    return value.message;
  }
  return null;
}

function readPass(value: unknown): {
  passCode: string | null;
  updatedAt: string | null;
  expiresAt: string | null;
} | null {
  if (
    typeof value !== "object" ||
    value === null ||
    !("passCode" in value) ||
    !("updatedAt" in value) ||
    !("expiresAt" in value)
  ) {
    return null;
  }
  const passCode = value.passCode;
  const updatedAt = value.updatedAt;
  const expiresAt = value.expiresAt;
  if (
    (passCode !== null && typeof passCode !== "string") ||
    (updatedAt !== null && typeof updatedAt !== "string") ||
    (expiresAt !== null && typeof expiresAt !== "string")
  ) {
    return null;
  }
  return { passCode, updatedAt, expiresAt };
}

function formatTime(value: string): string {
  return new Intl.DateTimeFormat("en-NG", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Africa/Lagos",
  }).format(new Date(value));
}

const MEMBER_ATTENDANCE_ICONS = { qr: QrCodeIcon, clock: ClockIcon } as const;

function MemberGlyph({ name }: { name: keyof typeof MEMBER_ATTENDANCE_ICONS }) {
  const Icon = MEMBER_ATTENDANCE_ICONS[name];
  return <Icon size="nav" />;
}

export function MemberAttendancePanel({ initialHistory }: Props) {
  const { showToast } = useToast();
  const [passCode, setPassCode] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [expiresAt, setExpiresAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setFailed(false);
    setMessage("");
    void fetch("/api/member/attendance/pass", { cache: "no-store" })
      .then(async (response) => {
        const result: unknown = await response.json();
        if (!response.ok) throw new Error(responseMessage(result) ?? "Your pass is unavailable.");
        const pass = readPass(result);
        if (!pass) throw new Error("The membership pass response was invalid.");
        if (active) {
          setPassCode(pass.passCode);
          setUpdatedAt(pass.updatedAt);
          setExpiresAt(pass.expiresAt);
        }
      })
      .catch((error: unknown) => {
        if (active) {
          setFailed(true);
          setMessage(error instanceof Error ? error.message : "Your pass is unavailable.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [loadAttempt]);

  async function generatePass() {
    if (passCode && !window.confirm("Regenerate this QR pass? The previous code will stop working immediately.")) {
      return;
    }
    setBusy(true);
    setFailed(false);
    setMessage("");
    try {
      const response = await fetch("/api/member/attendance/pass", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rotate: true }),
      });
      const result: unknown = await response.json();
      if (!response.ok) throw new Error(responseMessage(result) ?? "Your pass could not be generated.");
      const pass = readPass(result);
      if (!pass?.passCode) throw new Error("The generated membership pass was invalid.");
      setPassCode(pass.passCode);
      setUpdatedAt(pass.updatedAt);
      setExpiresAt(pass.expiresAt);
      setMessage(pass.updatedAt ? "Your secure membership pass is ready." : "Your membership pass is ready.");
      showToast({ title: "Membership pass regenerated", description: "Your previous QR code has been replaced.", variant: "success" });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Your pass could not be generated.";
      setFailed(true);
      setMessage(message);
      showToast({ title: "Membership pass could not be generated", description: message, variant: "error" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      className="people-card attendance-member-panel member-attendance-panel"
      id="member-pass"
      aria-labelledby="member-attendance-title"
      aria-busy={loading}
    >
      <header className="member-attendance-panel__heading">
        <div>
          <p className="member-kicker">GYM ACCESS</p>
          <h2 id="member-attendance-title">Your membership pass</h2>
          <p>Show your secure pass at reception. Your membership is verified live at every check-in.</p>
        </div>
        <span className="member-attendance-panel__badge">
          <span aria-hidden="true" />
          Server verified
        </span>
      </header>

      {message ? (
        <Feedback tone={failed ? "error" : "info"} className="member-pass-message">
          {message}
        </Feedback>
      ) : null}

      <div className="attendance-member-pass">
        <div className="attendance-member-pass__code">
          {loading ? (
            <div className="member-pass-skeleton" role="status" aria-label="Loading your membership pass">
              <span />
              <span />
              <span />
            </div>
          ) : passCode ? (
            <>
              <div className="attendance-qr">
                <QRCodeSVG value={passCode} size={220} level="M" title="LAMAR FITNESS membership QR pass" />
              </div>
              <p className="member-pass-private">
                Keep this pass private. Reception verifies your current eligibility separately.
              </p>
              <div className="member-pass-dates">
                {updatedAt ? <time dateTime={updatedAt}>Issued {formatTime(updatedAt)}</time> : null}
                {expiresAt ? <time dateTime={expiresAt}>Expires {formatTime(expiresAt)}</time> : null}
              </div>
            </>
          ) : (
            <EmptyState
              align="center"
              headingLevel={3}
              icon={<MemberGlyph name="qr" />}
              title={updatedAt ? "Your previous QR pass is no longer valid." : "No active QR pass."}
              body="Issue a current pass when you are ready to use reception check-in."
            />
          )}
        </div>
        <div className="attendance-member-pass__actions">
          <p className="member-kicker">PRIVATE GYM ACCESS</p>
          <h3>{passCode ? "Manage your pass" : "Create your pass"}</h3>
          <p>
            Your pass contains a revocable random token, not your name, member number or payment
            information. It expires automatically after 90 days.
          </p>
          <Button
            variant="secondary"
            className="settings-save"
            type="button"
            disabled={busy || loading}
            onClick={() => void generatePass()}
          >
            {busy
              ? "Securing pass…"
              : passCode
                ? "Regenerate QR pass"
                : updatedAt
                  ? "Issue a new QR pass"
                  : "Generate QR pass"}
          </Button>
          {failed && !passCode ? (
            <Button
              variant="secondary"
              type="button"
              disabled={busy || loading}
              onClick={() => setLoadAttempt((attempt) => attempt + 1)}
            >
              Retry loading pass
            </Button>
          ) : null}
        </div>
      </div>

      <div className="member-attendance-history">
        <div className="member-attendance-history__heading">
          <div>
            <p className="member-kicker">YOUR VISITS</p>
            <h3>Attendance history</h3>
          </div>
          <span>
            {initialHistory.length === 50
              ? "Latest 50 visits"
              : `${initialHistory.length} visit${initialHistory.length === 1 ? "" : "s"}`}
          </span>
        </div>
        {initialHistory.length ? (
          <Table variant="admin" label="Attendance history table" className="member-attendance-table">
            <thead>
              <tr><th scope="col">Gym day</th><th scope="col">Checked in</th></tr>
            </thead>
            <tbody>
              {initialHistory.map((entry) => (
                <tr key={`${entry.checkInDate}-${entry.checkedInAt}`}>
                  <td data-label="Gym day">{entry.checkInDate}</td>
                  <td data-label="Checked in">{formatTime(entry.checkedInAt)}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        ) : (
          <EmptyState
            size="compact"
            headingLevel={3}
            icon={<MemberGlyph name="clock" />}
            title="No attendance history."
            body="Successful check-ins will appear here after reception verifies your membership."
          />
        )}
      </div>
    </section>
  );
}
