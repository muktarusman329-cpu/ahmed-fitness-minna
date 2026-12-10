"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Feedback as FeedbackRow } from "@/components/ui/Feedback";
import { Button } from "@/components/ui/Button";
import { TextInput } from "@/components/ui/TextInput";
import { fieldIds } from "@/components/ui/Field";

export type FormMode = "idle" | "busy" | "success" | "error";

/**
 * Auth panels keep their own warm skin; only the shared markup and roles are reused.
 * `busy` is an in-flight status, so it stays on the polite side of the primitive.
 */
export function Feedback({ mode, message }: { mode: FormMode; message: string }) {
  if (mode === "idle" || !message) return null;
  return (
    <FeedbackRow
      tone={mode === "error" ? "error" : "success"}
      icon={false}
      className={mode === "error" ? "auth-feedback auth-feedback--error" : "auth-feedback"}
    >
      {message}
    </FeedbackRow>
  );
}

export function useHydrated() {
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);
  return hydrated;
}

export function SubmitButton({ busy, children }: { busy: boolean; children: ReactNode }) {
  const hydrated = useHydrated();
  return (
    <Button
      variant="primary"
      className="auth-submit"
      type="submit"
      disabled={busy || !hydrated}
      aria-busy={busy || undefined}
    >
      {busy ? "Please wait…" : children}
    </Button>
  );
}

export function getEmailError(email: string): string {
  const normalizedEmail = email.trim();
  if (!normalizedEmail) return "Enter your email address.";
  if (normalizedEmail.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    return "Enter a valid email address.";
  }
  return "";
}

export function EmailField({
  id,
  value,
  error,
  label = "Email address",
  onChange,
  onBlur,
}: {
  id: string;
  value: string;
  error: string;
  label?: string;
  onChange: (value: string) => void;
  onBlur: () => void;
}) {
  /* `.auth-field` owns the panel look, so this wrapper stays hand-rolled; it borrows
     the ids `Field` would have generated so `TextInput` cannot drift out of sync. */
  const { errorId } = fieldIds(id);
  return (
    <div className="auth-field">
      <label className="auth-label" htmlFor={id}>{label}</label>
      <TextInput
        className="auth-input"
        id={id}
        name="email"
        type="email"
        placeholder="you@example.com"
        autoComplete="email"
        maxLength={254}
        required
        value={value}
        error={error}
        onChange={(event) => onChange(event.currentTarget.value)}
        onBlur={onBlur}
      />
      {error ? <p className="auth-field-error" id={errorId} role="alert">{error}</p> : null}
    </div>
  );
}
