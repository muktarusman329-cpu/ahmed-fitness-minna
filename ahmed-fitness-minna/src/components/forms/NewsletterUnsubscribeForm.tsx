"use client";

import { useState } from "react";
import { useToast } from "@/components/ui/ToastProvider";
import { Button } from "@/components/ui/Button";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { Feedback } from "@/components/ui/Feedback";

export function NewsletterUnsubscribeForm({
  email,
  token,
}: {
  email: string;
  token: string;
}) {
  const { showToast } = useToast();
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
        showToast({
          title: "Unsubscribed",
          description: "You will no longer receive gym updates.",
          variant: "success",
        });
        return;
      }
      const failure = body?.message ?? "We could not update that subscription.";
      setStatus("error");
      setMessage(failure);
      showToast({
        title: "Subscription could not be updated",
        description: failure,
        variant: "error",
      });
    } catch {
      const failure = "We could not reach the server. Check your connection and try again.";
      setStatus("error");
      setMessage(failure);
      showToast({
        title: "Subscription could not be updated",
        description: failure,
        variant: "error",
      });
    }
  }

  if (status === "success") {
    return (
      <div className="form-success" role="status">
        <h3>Unsubscribed</h3>
        <p>{message}</p>
        <ButtonLink href="/" variant="secondary">
          Back to the website
        </ButtonLink>
      </div>
    );
  }

  return (
    <div className="form-card">
      <p>
        Unsubscribe <strong>{email}</strong> from the gym newsletter?
      </p>
      <Button onClick={unsubscribe} loading={status === "submitting"}>
        {status === "submitting" ? "Updating…" : "Confirm unsubscribe"}
      </Button>
      {status === "error" ? <Feedback tone="error">{message}</Feedback> : null}
    </div>
  );
}
