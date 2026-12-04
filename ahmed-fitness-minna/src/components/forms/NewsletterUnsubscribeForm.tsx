"use client";

import Link from "next/link";
import { useState } from "react";

export function NewsletterUnsubscribeForm({
  email,
  token,
}: {
  email: string;
  token: string;
}) {
  const [status, setStatus] = useState<"idle" | "submitting" | "success" | "error">("idle");
  const [message, setMessage] = useState("");

  async function unsubscribe() {
    setStatus("submitting");
    setMessage("");
    try {
      const response = await fetch("/api/newsletter/unsubscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, token }),
      });
      const body = (await response.json().catch(() => null)) as
        | { ok?: boolean; message?: string }
        | null;
      if (response.ok && body?.ok) {
        setStatus("success");
        setMessage(body.message ?? "You have been unsubscribed.");
        return;
      }
      setStatus("error");
      setMessage(body?.message ?? "We could not update that subscription.");
    } catch {
      setStatus("error");
      setMessage("We could not reach the server. Check your connection and try again.");
    }
  }

  if (status === "success") {
    return (
      <div className="form-success" role="status">
        <h3>Unsubscribed</h3>
        <p>{message}</p>
        <Link className="btn btn--secondary" href="/">
          Back to the website
        </Link>
      </div>
    );
  }

  return (
    <div className="form-card">
      <p>
        Unsubscribe <strong>{email}</strong> from the gym newsletter?
      </p>
      <button
        className="btn btn--primary"
        type="button"
        onClick={unsubscribe}
        disabled={status === "submitting"}
      >
        {status === "submitting" ? "Updating…" : "Confirm unsubscribe"}
      </button>
      {status === "error" ? (
        <p className="form-alert" role="alert">
          {message}
        </p>
      ) : null}
    </div>
  );
}
