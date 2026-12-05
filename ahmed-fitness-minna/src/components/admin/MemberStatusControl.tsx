"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function MemberStatusControl({
  userId,
  status,
}: {
  userId: string;
  status: "active" | "suspended" | "unverified";
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);
  const suspended = status === "suspended";

  async function updateStatus() {
    const nextStatus = suspended ? "active" : "suspended";
    if (!window.confirm(`${suspended ? "Reactivate" : "Suspend"} this member account?`)) return;
    setBusy(true);
    setMessage("");
    setFailed(false);
    try {
      const response = await fetch(`/api/admin/members/${encodeURIComponent(userId)}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      const result: unknown = await response.json();
      if (!response.ok) {
        const errorMessage =
          typeof result === "object" &&
          result !== null &&
          "message" in result &&
          typeof result.message === "string"
            ? result.message
            : "Member account status could not be changed.";
        throw new Error(errorMessage);
      }
      setMessage(nextStatus === "active" ? "Member reactivated." : "Member suspended.");
      router.refresh();
    } catch (error) {
      setFailed(true);
      setMessage(error instanceof Error ? error.message : "Member status update failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="people-action">
      <button
        className={suspended ? "settings-secondary" : "settings-remove"}
        type="button"
        disabled={busy}
        onClick={updateStatus}
      >
        {busy ? "Updating…" : suspended ? "Reactivate member" : "Suspend member"}
      </button>
      {message ? (
        <p className={failed ? "people-hint settings-feedback--error" : "people-hint"} role={failed ? "alert" : "status"}>
          {message}
        </p>
      ) : null}
    </div>
  );
}
