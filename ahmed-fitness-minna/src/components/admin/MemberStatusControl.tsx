"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/ui/ToastProvider";
import { Button } from "@/components/ui/Button";
import { Feedback } from "@/components/ui/Feedback";

export function MemberStatusControl({
  userId,
  status,
}: {
  userId: string;
  status: "active" | "suspended" | "unverified";
}) {
  const router = useRouter();
  const { showToast } = useToast();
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
      const successMessage = nextStatus === "active" ? "Member reactivated." : "Member suspended.";
      setMessage(successMessage);
      showToast({ title: successMessage, variant: "success" });
      router.refresh();
    } catch (error) {
      const message = error instanceof Error ? error.message : "Member status update failed.";
      setFailed(true);
      setMessage(message);
      showToast({ title: "Member status could not be updated", description: message, variant: "error" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="people-action">
      <Button
        variant={suspended ? "secondary" : "danger"}
        type="button"
        loading={busy}
        onClick={updateStatus}
      >
        {suspended ? "Reactivate member" : "Suspend member"}
      </Button>
      {message ? (
        <Feedback tone={failed ? "error" : "info"}>
          {message}
        </Feedback>
      ) : null}
    </div>
  );
}
