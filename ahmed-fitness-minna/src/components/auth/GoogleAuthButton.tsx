"use client";

import { useState } from "react";
import { authClient } from "@/lib/auth-client";
import { Feedback } from "@/components/ui/Feedback";
import { useToast } from "@/components/ui/ToastProvider";
import { getOAuthStartErrorMessage } from "@/lib/auth-oauth";

function GoogleMark() {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 48 48"
      className="auth-oauth-button__icon"
    >
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}

export function GoogleAuthButton({
  enabled,
  callbackPath,
  errorPath,
  initialError = null,
}: {
  enabled: boolean;
  callbackPath: string;
  errorPath: string;
  initialError?: string | null;
}) {
  const { showToast } = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(initialError ?? "");

  async function startGoogleSignIn() {
    if (busy || !enabled) return;
    setBusy(true);
    setError("");
    try {
      try { window.sessionStorage.setItem("ahmed-fitness:google-sign-in-pending", String(Date.now())); } catch {}
      const result = await authClient.signIn.social({
        provider: "google",
        callbackURL: `${window.location.origin}${callbackPath}`,
        errorCallbackURL: `${window.location.origin}${errorPath}`,
      });
      if (result.error) {
        try { window.sessionStorage.removeItem("ahmed-fitness:google-sign-in-pending"); } catch {}
        const message = getOAuthStartErrorMessage((result.error as { code?: string }).code);
        setError(message);
        showToast({ title: "Google sign-in could not start", description: message, variant: "error" });
        setBusy(false);
        return;
      }
      // Better Auth redirects the browser on success; keep the busy state until
      // the navigation replaces this page.
    } catch {
      try { window.sessionStorage.removeItem("ahmed-fitness:google-sign-in-pending"); } catch {}
      setError("We could not reach Google right now. Check your connection and try again.");
      showToast({ title: "Google sign-in unavailable", description: "Check your connection and try again.", variant: "error" });
      setBusy(false);
    }
  }

  return (
    <div className="auth-oauth">
      {/* Documented exception to rule 1: `.auth-oauth-button` owns its own spinner markup and
          the session handoff, so it stays a raw button with its label and busy state intact. */}
      <button
        type="button"
        className="auth-oauth-button"
        aria-busy={busy}
        aria-describedby={!enabled ? "google-auth-unavailable" : undefined}
        disabled={busy || !enabled}
        onClick={() => void startGoogleSignIn()}
      >
        {busy ? <span className="auth-oauth-spinner" aria-hidden="true" /> : <GoogleMark />}
        {busy ? "Connecting to Google…" : "Continue with Google"}
      </button>
      {!enabled ? (
        <p className="auth-oauth-note" id="google-auth-unavailable">
          Google sign-in is not configured for this environment. Use your email and password.
        </p>
      ) : null}
      {error ? (
        <Feedback tone="error" icon={false} className="auth-feedback auth-feedback--error">
          {error}
        </Feedback>
      ) : null}
      <p className="auth-divider"><span>or continue with email</span></p>
    </div>
  );
}
