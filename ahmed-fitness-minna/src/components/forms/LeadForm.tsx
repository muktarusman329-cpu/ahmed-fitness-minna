"use client";

import Link from "next/link";
import { useId, useState, type FormEvent } from "react";
import { CheckCircleIcon, SendIcon } from "@/components/ui/Icons";
import { Button } from "@/components/ui/Button";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { Feedback } from "@/components/ui/Feedback";
import { Field } from "@/components/ui/Field";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import { TextInput } from "@/components/ui/TextInput";
import type { Plan } from "@/config/schema";
import { useToast } from "@/components/ui/ToastProvider";

type LeadFormProps = {
  plans: Pick<Plan, "slug" | "name">[];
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
  consent,
  successTitle,
  successBody,
  alreadyBody,
  defaultInterest,
  compact = false,
}: LeadFormProps) {
  const uid = useId();
  const { showToast } = useToast();
  const [status, setStatus] = useState<FormStatus>("idle");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [whatsappUrl, setWhatsappUrl] = useState<string | null>(null);

  const fieldId = (name: string) => `${uid}-${name}`;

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
          showToast({ title: "Request already received", description: alreadyBody, variant: "info" });
          return;
        }

        setStatus("success");
        setMessage(successBody);
        showToast({ title: "Request sent", description: successBody, variant: "success" });

        if (typeof body.whatsappUrl === "string" && body.whatsappUrl) {
          const nextUrl = body.whatsappUrl;
          setWhatsappUrl(nextUrl);
          window.setTimeout(() => window.location.assign(nextUrl), 1400);
        }
        return;
      }

      setStatus("error");
      setErrors(body?.errors && typeof body.errors === "object" ? body.errors : {});
      const errorMessage = body?.message ?? "We could not send that request. Please try again.";
      setMessage(errorMessage);
      showToast({ title: "Request could not be sent", description: errorMessage, variant: "error" });
    } catch {
      setStatus("error");
      const errorMessage = "We could not reach the server. Check your connection and try again.";
      setMessage(errorMessage);
      showToast({ title: "Connection problem", description: errorMessage, variant: "error" });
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
          <CheckCircleIcon size="feature" />
        </span>
        <h3>{successTitle}</h3>
        <p>{status === "duplicate" ? alreadyBody : message || successBody}</p>
        {whatsappUrl ? (
          <ButtonLink href={whatsappUrl} newTab>
            Continue on WhatsApp
          </ButtonLink>
        ) : null}
        <Button variant="ghost" onClick={resetForm}>
          Send another request
        </Button>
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
        <Field id={fieldId("name")} label="Full name">
          <TextInput
            id={fieldId("name")}
            name="name"
            type="text"
            autoComplete="name"
            required
            maxLength={80}
            error={errors.name}
          />
        </Field>

        <Field id={fieldId("phone")} label="Phone number">
          <TextInput
            id={fieldId("phone")}
            name="phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            required
            error={errors.phone}
          />
        </Field>

        <Field id={fieldId("email")} label={<>Email{" "}</>} optional>
          <TextInput
            id={fieldId("email")}
            name="email"
            type="email"
            autoComplete="email"
            maxLength={120}
            error={errors.email}
          />
        </Field>

        <Field id={fieldId("interest")} label="I’m interested in">
          <Select
            id={fieldId("interest")}
            name="interest"
            defaultValue={defaultInterest}
            required
            error={errors.interest}
          >
            {plans.length > 0 ? (
              plans.map((plan) => (
                <option key={plan.slug} value={plan.slug}>
                  {plan.name}
                </option>
              ))
            ) : (
              <option value="general-enquiry">General enquiry</option>
            )}
          </Select>
        </Field>

        <Field id={fieldId("message")} label={<>Message{" "}</>} optional className="field--full">
          <Textarea
            id={fieldId("message")}
            name="message"
            rows={compact ? 3 : 4}
            maxLength={800}
            placeholder="How can we help?"
            error={errors.message}
          />
        </Field>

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
          <Feedback tone="error">{message}</Feedback>
        ) : null}
      </div>

      <Button
        type="submit"
        size="large"
        fullWidth
        loading={status === "submitting"}
        iconRight={
          status === "submitting" ? undefined : <SendIcon size="control" aria-hidden="true" />
        }
      >
        {status === "submitting" ? "Sending…" : "Send request"}
      </Button>

      <p className="form-consent">
        {consent} <Link href="/privacy">Read the privacy notice</Link>.
      </p>
    </form>
  );
}
