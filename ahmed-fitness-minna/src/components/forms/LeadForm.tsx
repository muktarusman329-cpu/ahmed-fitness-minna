"use client";

import Link from "next/link";
import { useId, useState, type FormEvent } from "react";
import {
  AlertIcon,
  CheckCircleIcon,
  SendIcon,
  SpinnerIcon,
} from "@/components/ui/Icons";
import { ButtonLink } from "@/components/ui/ButtonLink";
import type { Plan } from "@/config/schema";

type LeadFormProps = {
  plans: Pick<Plan, "slug" | "name">[];
  freeTrialLabel: string;
  consent: string;
  successTitle: string;
  successBody: string;
  alreadyBody: string;
  defaultInterest: string;
  compact?: boolean;
};

type ApiResponse = {
  ok?: boolean;
  duplicate?: boolean;
  message?: string;
  errors?: Record<string, string>;
  whatsappUrl?: string | null;
};

type FormStatus = "idle" | "submitting" | "success" | "duplicate" | "error";

export function LeadForm({
  plans,
  freeTrialLabel,
  consent,
  successTitle,
  successBody,
  alreadyBody,
  defaultInterest,
  compact = false,
}: LeadFormProps) {
  const uid = useId();
  const [status, setStatus] = useState<FormStatus>("idle");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [whatsappUrl, setWhatsappUrl] = useState<string | null>(null);

  const fieldId = (name: string) => `${uid}-${name}`;
  const describedBy = (name: string) =>
    errors[name] ? `${uid}-${name}-error` : undefined;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (status === "submitting") return;

    const form = event.currentTarget;
    const data = new FormData(form);
    const payload = {
      name: String(data.get("name") ?? ""),
      phone: String(data.get("phone") ?? ""),
      email: String(data.get("email") ?? ""),
      interest: String(data.get("interest") ?? ""),
      message: String(data.get("message") ?? ""),
      website: String(data.get("website") ?? ""),
    };

    setStatus("submitting");
    setErrors({});
    setMessage("");

    try {
      const response = await fetch("/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = (await response.json().catch(() => null)) as ApiResponse | null;

      if (response.ok && body?.ok) {
        if (body.duplicate) {
          setStatus("duplicate");
          setMessage(alreadyBody);
          return;
        }

        setStatus("success");
        setMessage(successBody);

        if (typeof body.whatsappUrl === "string" && body.whatsappUrl) {
          const nextUrl = body.whatsappUrl;
          setWhatsappUrl(nextUrl);
          window.setTimeout(() => window.location.assign(nextUrl), 1400);
        }
        return;
      }

      setStatus("error");
      setErrors(body?.errors && typeof body.errors === "object" ? body.errors : {});
      setMessage(body?.message ?? "We could not send that request. Please try again.");
    } catch {
      setStatus("error");
      setMessage(
        "We could not reach the server. Check your connection and try again, or message us on WhatsApp.",
      );
    }
  }

  function resetForm() {
    setStatus("idle");
    setErrors({});
    setMessage("");
    setWhatsappUrl(null);
  }

  if (status === "success" || status === "duplicate") {
    return (
      <div className={`form-success${compact ? " form-success--compact" : ""}`} role="status">
        <span className="form-success__icon" aria-hidden="true">
          <CheckCircleIcon size={26} />
        </span>
        <h3>{successTitle}</h3>
        <p>{status === "duplicate" ? alreadyBody : message || successBody}</p>
        {whatsappUrl ? (
          <ButtonLink href={whatsappUrl} newTab>
            Continue on WhatsApp
          </ButtonLink>
        ) : null}
        <button type="button" className="text-button" onClick={resetForm}>
          Send another request
        </button>
      </div>
    );
  }

  return (
    <form
      className={`lead-form${compact ? " lead-form--compact" : ""}`}
      onSubmit={handleSubmit}
      noValidate
      aria-busy={status === "submitting"}
    >
      <div className="form-grid">
        <div className="field">
          <label htmlFor={fieldId("name")}>Full name</label>
          <input
            id={fieldId("name")}
            name="name"
            type="text"
            autoComplete="name"
            required
            maxLength={80}
            aria-invalid={errors.name ? true : undefined}
            aria-describedby={describedBy("name")}
          />
          {errors.name ? (
            <p className="field-error" id={`${uid}-name-error`}>
              {errors.name}
            </p>
          ) : null}
        </div>

        <div className="field">
          <label htmlFor={fieldId("phone")}>Phone number</label>
          <input
            id={fieldId("phone")}
            name="phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            required
            placeholder="0801 234 5678"
            aria-invalid={errors.phone ? true : undefined}
            aria-describedby={describedBy("phone")}
          />
          {errors.phone ? (
            <p className="field-error" id={`${uid}-phone-error`}>
              {errors.phone}
            </p>
          ) : null}
        </div>

        <div className="field">
          <label htmlFor={fieldId("email")}>
            Email <span className="field-optional">(optional)</span>
          </label>
          <input
            id={fieldId("email")}
            name="email"
            type="email"
            autoComplete="email"
            maxLength={120}
            aria-invalid={errors.email ? true : undefined}
            aria-describedby={describedBy("email")}
          />
          {errors.email ? (
            <p className="field-error" id={`${uid}-email-error`}>
              {errors.email}
            </p>
          ) : null}
        </div>

        <div className="field">
          <label htmlFor={fieldId("interest")}>I’m interested in</label>
          <select
            id={fieldId("interest")}
            name="interest"
            defaultValue={defaultInterest}
            required
            aria-invalid={errors.interest ? true : undefined}
            aria-describedby={describedBy("interest")}
          >
            <option value="free-trial">{freeTrialLabel}</option>
            {plans.map((plan) => (
              <option key={plan.slug} value={plan.slug}>
                {plan.name}
              </option>
            ))}
          </select>
          {errors.interest ? (
            <p className="field-error" id={`${uid}-interest-error`}>
              {errors.interest}
            </p>
          ) : null}
        </div>

        <div className="field field--full">
          <label htmlFor={fieldId("message")}>
            Message <span className="field-optional">(optional)</span>
          </label>
          <textarea
            id={fieldId("message")}
            name="message"
            rows={compact ? 3 : 4}
            maxLength={800}
            placeholder="Anything we should know before your first session?"
            aria-invalid={errors.message ? true : undefined}
            aria-describedby={describedBy("message")}
          />
          {errors.message ? (
            <p className="field-error" id={`${uid}-message-error`}>
              {errors.message}
            </p>
          ) : null}
        </div>

        <div className="hp-field" aria-hidden="true">
          <label htmlFor={fieldId("website")}>Website</label>
          <input
            id={fieldId("website")}
            name="website"
            type="text"
            tabIndex={-1}
            autoComplete="off"
          />
        </div>
      </div>

      <div className="form-status" aria-live="polite">
        {status === "error" && message ? (
          <p className="form-alert" role="alert">
            <AlertIcon size={18} aria-hidden="true" />
            <span>{message}</span>
          </p>
        ) : null}
      </div>

      <button type="submit" className="btn btn--primary btn--large btn--full" disabled={status === "submitting"}>
        {status === "submitting" ? (
          <>
            <SpinnerIcon size={18} aria-hidden="true" className="spin" />
            Sending…
          </>
        ) : (
          <>
            Send request
            <SendIcon size={18} aria-hidden="true" />
          </>
        )}
      </button>

      <p className="form-consent">
        {consent} <Link href="/privacy">Read the privacy notice</Link>.
      </p>
    </form>
  );
}
