"use client";

import Link from "next/link";
import { useState } from "react";

export function NewsletterConfirmForm({ token }: { token: string }) {
  const [status, setStatus] = useState<"idle" | "submitting" | "success" | "error">("idle");
  const [message, setMessage] = useState("");

  async function confirm() {
    setStatus("submitting");
    setMessage("");
    try {
      const response = await fetch("/api/newsletter/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      const body = (await response.json().catch(() => null)) as
        | { ok?: boolean; message?: string }
        | null;
      if (response.ok && body?.ok) {
        setStatus("success");
        setMessage(body.message ?? "Your subscription is confirmed.");
        return;
      }
      setStatus("error");
      setMessage(body?.message ?? "We could not confirm that subscription.");
    } catch {
      setStatus("error");
      setMessage("We could not reach the server. Check your connection and try again.");
    }
  }

  if (status === "success") {
    return (
      <div className="form-success" role="status">
        <h3>Subscription confirmed</h3>
        <p>{message}</p>
        <Link className="btn btn--secondary" href="/">
          Back to the website
        </Link>
      </div>
    );
  }

  return (
    <div className="form-card">
      <p>Confirm that you want to receive occasional updates from the gym.</p>
      <button
        className="btn btn--primary"
        type="button"
        onClick={confirm}
        disabled={status === "submitting"}
      >
        {status === "submitting" ? "Confirming…" : "Confirm subscription"}
      </button>
      {status === "error" ? (
        <p className="form-alert" role="alert">
          {message}
        </p>
      ) : null}
    </div>
  );
}
