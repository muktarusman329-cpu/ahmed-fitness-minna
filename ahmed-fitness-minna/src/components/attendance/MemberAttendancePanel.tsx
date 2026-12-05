"use client";

import { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import type { AttendanceHistoryEntry } from "@/server/attendance-service";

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

function MemberGlyph({ name }: { name: "qr" | "clock" }) {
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
      {name === "qr" ? (
        <><path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h3v3h-3zM19 14h2M19 18v3M14 21h2" /></>
      ) : (
        <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>
      )}
    </svg>
  );
}

export function MemberAttendancePanel({ initialHistory }: Props) {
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
    } catch (error) {
      setFailed(true);
      setMessage(error instanceof Error ? error.message : "Your pass could not be generated.");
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
        <p
          className={`settings-feedback member-pass-message${failed ? " settings-feedback--error" : ""}`}
          role={failed ? "alert" : "status"}
        >
          {message}
        </p>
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
                <QRCodeSVG value={passCode} size={220} level="M" title="AHMED FITNESS membership QR pass" />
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
            <div className="member-pass-empty">
              <span className="member-summary-card__icon" aria-hidden="true"><MemberGlyph name="qr" /></span>
              <h3>{updatedAt ? "Your previous QR pass is no longer valid." : "No active QR pass."}</h3>
              <p>Issue a current pass when you are ready to use reception check-in.</p>
            </div>
          )}
        </div>
        <div className="attendance-member-pass__actions">
          <p className="member-kicker">PRIVATE GYM ACCESS</p>
          <h3>{passCode ? "Manage your pass" : "Create your pass"}</h3>
          <p>
            Your pass contains a revocable random token, not your name, member number or payment
            information. It expires automatically after 90 days.
          </p>
          <button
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
          </button>
          {failed && !passCode ? (
            <button
              className="settings-secondary"
              type="button"
              disabled={busy || loading}
              onClick={() => setLoadAttempt((attempt) => attempt + 1)}
            >
              Retry loading pass
            </button>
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
          <div className="people-table-wrap" role="region" aria-label="Attendance history table" tabIndex={0}>
            <table className="people-table member-attendance-table">
              <thead>
                <tr><th scope="col">Gym day</th><th scope="col">Checked in</th></tr>
              </thead>
              <tbody>
                {initialHistory.map((entry) => (
                  <tr key={`${entry.checkInDate}-${entry.checkedInAt}`}>
                    <td>{entry.checkInDate}</td>
                    <td>{formatTime(entry.checkedInAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="member-pass-empty member-pass-empty--history">
            <span className="member-summary-card__icon" aria-hidden="true"><MemberGlyph name="clock" /></span>
            <h3>No attendance history.</h3>
            <p>Successful check-ins will appear here after reception verifies your membership.</p>
          </div>
        )}
      </div>
    </section>
  );
}
