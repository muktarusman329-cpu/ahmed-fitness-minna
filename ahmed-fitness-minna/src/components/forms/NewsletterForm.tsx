"use client";

import Link from "next/link";
import { useId, useState, type FormEvent } from "react";

type Status = "idle" | "submitting" | "success" | "duplicate" | "error";

export function NewsletterForm() {
  const uid = useId();
  const [status, setStatus] = useState<Status>("idle");
  const [message, setMessage] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (status === "submitting") return;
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
        | { ok?: boolean; duplicate?: boolean; message?: string }
        | null;

      if (response.ok && body?.ok) {
        setStatus(body.duplicate ? "duplicate" : "success");
        setMessage(
          body.duplicate
            ? "This email is already on the list."
            : "You are subscribed. No marketing email is sent from this demo.",
        );
        form.reset();
        return;
      }

      setStatus("error");
      setMessage(body?.message ?? "We could not save that subscription.");
    } catch {
      setStatus("error");
      setMessage("We could not reach the server. Check your connection and try again.");
    }
  }

  return (
    <form className="newsletter-form" onSubmit={handleSubmit} noValidate>
      <div className="newsletter-form__intro">
        <h2>Newsletter</h2>
        <p>Get occasional gym updates. No marketing email is sent from this demo.</p>
      </div>
      <div className="newsletter-form__fields">
        <label className="sr-only" htmlFor={`${uid}-email`}>
          Email address
        </label>
        <input
          className="auth-input"
          id={`${uid}-email`}
          name="email"
          type="email"
          autoComplete="email"
          placeholder="you@example.com"
          maxLength={254}
          required
        />
        <label className="newsletter-form__consent">
          <input name="consent" type="checkbox" required />
          <span>
            I agree to receive updates from this gym. See the{" "}
            <Link href="/privacy">privacy notice</Link>.
          </span>
        </label>
        <button
          className="btn btn--primary newsletter-form__submit"
          type="submit"
          disabled={status === "submitting"}
        >
          {status === "submitting" ? "Saving…" : "Subscribe"}
        </button>
        <div className="hp-field" aria-hidden="true">
          <label htmlFor={`${uid}-website`}>Website</label>
          <input id={`${uid}-website`} name="website" type="text" tabIndex={-1} autoComplete="off" />
        </div>
        {message ? (
          <p
            className={
              status === "error" ? "newsletter-form__message is-error" : "newsletter-form__message"
            }
            role="status"
          >
            {message}
          </p>
        ) : null}
      </div>
    </form>
  );
}
