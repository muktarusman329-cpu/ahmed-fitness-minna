"use client";

import Link from "next/link";
import { useId, useRef, useState, type FormEvent } from "react";
import { useToast } from "@/components/ui/ToastProvider";
import { Button } from "@/components/ui/Button";
import { Feedback } from "@/components/ui/Feedback";
import { TextInput } from "@/components/ui/TextInput";

type Status = "idle" | "submitting" | "success" | "error";

export function NewsletterForm() {
  const uid = useId();
  const { showToast } = useToast();
  const submitting = useRef(false);
  const [status, setStatus] = useState<Status>("idle");
  const [message, setMessage] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (status === "submitting" || submitting.current) return;
    submitting.current = true;
    const form = event.currentTarget;
    const data = new FormData(form);
    setStatus("submitting");
    setMessage("");

    try {
      const response = await fetch("/api/newsletter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: String(data.get("email") ?? ""),
          consent: data.get("consent") === "on",
          website: String(data.get("website") ?? ""),
          source: "footer",
        }),
      });
      const body = (await response.json().catch(() => null)) as
        | { ok?: boolean; message?: string }
        | null;

      if (response.ok && body?.ok) {
        setStatus("success");
        setMessage(
          body.message ?? "Check your inbox to confirm your subscription.",
        );
        showToast({ title: "Subscription request received", description: "Check your inbox to confirm your subscription.", variant: "success" });
        form.reset();
        return;
      }

      setStatus("error");
      const errorMessage = body?.message ?? "We could not save that subscription.";
      setMessage(errorMessage);
      showToast({ title: "Subscription could not be saved", description: errorMessage, variant: "error" });
    } catch {
      setStatus("error");
      const errorMessage = "We could not reach the server. Check your connection and try again.";
      setMessage(errorMessage);
      showToast({ title: "Connection problem", description: errorMessage, variant: "error" });
    } finally {
      submitting.current = false;
    }
  }

  return (
    <form className="newsletter-form newsletter-form--footer" onSubmit={handleSubmit} noValidate>
      <div className="newsletter-form__row">
        <TextInput
          id={`${uid}-email`}
          className="auth-input"
          name="email"
          type="email"
          aria-label="Email address"
          autoComplete="email"
          placeholder="Enter your email"
          maxLength={254}
          required
        />
        <Button
          type="submit"
          className="newsletter-form__submit"
          loading={status === "submitting"}
        >
          {status === "submitting" ? "Saving…" : "Subscribe"}
        </Button>
      </div>
      <label className="newsletter-form__consent">
        <input name="consent" type="checkbox" required />
        <span>
          I agree to receive updates from this gym. See the{" "}
          <Link href="/privacy">privacy notice</Link>.
        </span>
      </label>
      <div className="hp-field" aria-hidden="true">
        <label htmlFor={`${uid}-website`}>Website</label>
        <input id={`${uid}-website`} name="website" type="text" tabIndex={-1} autoComplete="off" />
      </div>
      {message ? (
        <Feedback tone={status === "error" ? "error" : "success"}>{message}</Feedback>
      ) : null}
    </form>
  );
}
