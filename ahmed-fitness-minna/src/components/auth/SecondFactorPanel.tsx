"use client";

import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import { useToast } from "@/components/ui/ToastProvider";
import { TextInput } from "@/components/ui/TextInput";
import { Feedback, SubmitButton, type FormMode } from "@/components/auth/FormBits";
import { resolveAuthErrorCode } from "@/lib/auth-error";
import { EMAIL_OTP_LIFETIME_MINUTES } from "@/lib/auth-config";

export type SecondFactorMethod = "none" | "otp" | "totp";

const METHOD_SUMMARY: Record<SecondFactorMethod, string> = {
  none: "No second factor is active. Only your password protects this account.",
  otp: "Sign-ins ask for a six-digit code sent to your verified email address.",
  totp: "Sign-ins ask for a code from your authenticator app.",
};

/**
 * Email codes are the member-facing second factor. The server refuses them for
 * owner and administrator accounts, so this panel only ever offers the choice
 * where it is genuinely available.
 */
export function SecondFactorPanel({
  method,
  emailDeliveryConfigured,
}: {
  method: SecondFactorMethod;
  emailDeliveryConfigured: boolean;
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const submitting = useRef(false);
  const [password, setPassword] = useState("");
  const [mode, setMode] = useState<FormMode>("idle");
  const [message, setMessage] = useState("");

  const enabling = method !== "otp";
  const actionLabel = enabling ? "Turn on email codes" : "Turn off email codes";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    if (!password) {
      setMode("error");
      setMessage("Enter your password to confirm this change.");
      return;
    }

    submitting.current = true;
    setMode("busy");
    setMessage("");
    try {
      const result = enabling
        ? await authClient.twoFactor.enable({ password, method: "otp" })
        : await authClient.twoFactor.disable({ password });

      if (result.error) {
        const code = resolveAuthErrorCode(result.error);
        const copy =
          code === "MFA_METHOD_NOT_ALLOWED"
            ? "This account must use an authenticator app. Email codes are not offered here."
            : code === "OTP_NOT_CONFIGURED"
              ? "Email delivery is unavailable, so email codes cannot be turned on."
              : code === "RATE_LIMITED"
                ? "Too many attempts from this device. Please try again later."
                : code === "INVALID_PASSWORD"
                  ? "We could not verify that password. Re-enter it and try again."
                  : code === "NO_PASSWORD_CREDENTIAL"
                    ? "This account has no password to confirm, so email codes stay off."
                    : enabling
                      ? "We could not turn on email codes. Try again, and tell the gym owner if it keeps happening."
                      : "We could not turn off email codes. Try again, and tell the gym owner if it keeps happening.";
        setMode("error");
        setMessage(copy);
        showToast({
          title: enabling ? "Email codes stayed off" : "Email codes stayed on",
          description: copy,
          variant: "error",
        });
        return;
      }

      setPassword("");
      setMode("success");
      setMessage(
        enabling
          ? "Email codes are on. Your next sign-in will ask for one."
          : "Email codes are off. Keep your password safe — it is now your only factor.",
      );
      showToast({
        title: enabling ? "Email codes enabled" : "Email codes disabled",
        description: enabling
          ? "A code will be emailed at your next sign-in."
          : "Your account now relies on your password alone.",
        variant: enabling ? "success" : "warning",
      });
      // The two-factor client plugin raises the session signal on every
      // `/two-factor/*` response, so a refresh re-reads the stored method.
      router.refresh();
    } catch {
      setMode("error");
      setMessage("We could not reach the gym right now. Check your connection and try again.");
    } finally {
      submitting.current = false;
    }
  }

  return (
    <section className="auth-2fa" aria-labelledby="auth-2fa-title">
      <p className="auth-2fa__kicker">TWO-STEP SIGN-IN</p>
      <h2 id="auth-2fa-title" className="auth-2fa__title">Email sign-in codes</h2>
      <p className="auth-2fa__status" role="status">
        {method === "otp" ? <span className="auth-2fa__badge auth-2fa__badge--on">On</span> : null}
        {method === "totp" ? <span className="auth-2fa__badge">Authenticator app in use</span> : null}
        {METHOD_SUMMARY[method]}
      </p>
      {method === "totp" ? (
        <p className="auth-hint">
          Your authenticator app is already your second factor, so email codes stay unavailable.
        </p>
      ) : !emailDeliveryConfigured ? (
        <p className="auth-feedback auth-feedback--error" role="note">
          Email delivery is not configured, so sign-in codes cannot be delivered right now.
        </p>
      ) : (
        <form className="auth-form" method="post" noValidate aria-busy={mode === "busy"} onSubmit={submit}>
          <p className="auth-hint">
            Each code works once and expires after {EMAIL_OTP_LIFETIME_MINUTES} minutes. It is sent
            only to your verified email address.
          </p>
          <div className="auth-field">
            <label className="auth-label" htmlFor="second-factor-password">Confirm your password</label>
            <TextInput
              className="auth-input"
              id="second-factor-password"
              name="password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(event) => {
                setPassword(event.currentTarget.value);
                setMode("idle");
                setMessage("");
              }}
            />
          </div>
          <Feedback mode={mode} message={message} />
          <SubmitButton busy={mode === "busy"}>{actionLabel}</SubmitButton>
        </form>
      )}
    </section>
  );
}
