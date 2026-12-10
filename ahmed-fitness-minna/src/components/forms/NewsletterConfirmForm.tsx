"use client";

import { useState } from "react";
import { useToast } from "@/components/ui/ToastProvider";
import { Button } from "@/components/ui/Button";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { Feedback } from "@/components/ui/Feedback";

export function NewsletterConfirmForm({ token }: { token: string }) {
  const { showToast } = useToast();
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
        showToast({
          title: "Subscription confirmed",
          description: "You will receive occasional gym updates.",
          variant: "success",
        });
        return;
      }
      const failure = body?.message ?? "We could not confirm that subscription.";
      setStatus("error");
      setMessage(failure);
      showToast({
        title: "Subscription could not be confirmed",
        description: failure,
        variant: "error",
      });
    } catch {
      const failure = "We could not reach the server. Check your connection and try again.";
      setStatus("error");
      setMessage(failure);
      showToast({
        title: "Subscription could not be confirmed",
        description: failure,
        variant: "error",
      });
    }
  }

  if (status === "success") {
    return (
      <div className="form-success" role="status">
        <h3>Subscription confirmed</h3>
        <p>{message}</p>
        <ButtonLink href="/" variant="secondary">
          Back to the website
        </ButtonLink>
      </div>
    );
  }

  return (
    <div className="form-card">
      <p>Confirm that you want to receive occasional updates from the gym.</p>
      <Button onClick={confirm} loading={status === "submitting"}>
        {status === "submitting" ? "Confirming…" : "Confirm subscription"}
      </Button>
      {status === "error" ? <Feedback tone="error">{message}</Feedback> : null}
    </div>
  );
}
