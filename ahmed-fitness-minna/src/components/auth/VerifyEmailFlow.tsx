"use client";

import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import Link from "next/link";
import { authClient } from "@/lib/auth-client";
import { Feedback as FeedbackRow } from "@/components/ui/Feedback";
import { useToast } from "@/components/ui/ToastProvider";
import {
  EmailField,
  Feedback,
  SubmitButton,
  getEmailError,
  type FormMode,
} from "@/components/auth/FormBits";
import { resolveAuthErrorCode, resolveRetryAfterSeconds } from "@/lib/auth-error";
import { EMAIL_VERIFICATION_RESEND_COOLDOWN_SECONDS } from "@/lib/auth-config";

type Outcome =
  | { kind: "idle" }
  | { kind: "verifying" }
  | { kind: "verified" }
  | { kind: "failed"; title: string; body: string };

const OUTCOMES: Record<string, { title: string; body: string }> = {
  TOKEN_EXPIRED: {
    title: "That link has expired.",
    body: "Verification links stay usable for a day. Request a fresh one below.",
  },
  TOKEN_ALREADY_USED: {
    title: "That link has already been used.",
    body: "Each verification link works once. If your address is not verified yet, request a new link.",
  },
  INVALID_TOKEN: {
    title: "That link is not valid.",
    body: "The link may have been copied incomplete. Request a fresh one below.",
  },
  USER_NOT_FOUND: {
    title: "We could not match that link to an account.",
    body: "Check that you used the link sent to your gym email address, or request a new one.",
  },
  RATE_LIMITED: {
    title: "Too many verification attempts from this device.",
    body: "Wait a few minutes, then request a new link.",
  },
};

const GENERIC_FAILURE = {
  title: "We could not verify that link.",
  body: "Check your connection and try the link again, or request a new one below.",
};

export function VerifyEmailFlow({
  token,
  emailDeliveryConfigured,
}: {
  token: string | null;
  emailDeliveryConfigured: boolean;
}) {
  const { showToast } = useToast();
  const attempted = useRef(false);
  const [outcome, setOutcome] = useState<Outcome>(
    token ? { kind: "verifying" } : { kind: "idle" },
  );

  useEffect(() => {
    if (!token || attempted.current) return;
    attempted.current = true;
    const finish = (next: Outcome) => {
      // The token is single-use, so it must not linger in the address bar, in
      // browser history or in a later reload of this page.
      window.history.replaceState(null, "", window.location.pathname);
      setOutcome(next);
    };
    void authClient
      .verifyEmail({ query: { token } })
      .then((result) => {
        if (result.error) {
          const code = resolveAuthErrorCode(result.error) ?? "INVALID_TOKEN";
          const failure = OUTCOMES[code] ?? GENERIC_FAILURE;
          finish({ kind: "failed", ...failure });
          return;
        }
        finish({ kind: "verified" });
      })
      .catch(() => finish({ kind: "failed", ...GENERIC_FAILURE }));
    // The ref keeps verification to one claim per token even when React mounts
    // this effect twice in development.
  }, [token]);

  if (outcome.kind === "verifying") {
    return (
      <div className="auth-status" aria-busy="true">
        <FeedbackRow tone="info" icon={false} className="auth-feedback">
          Verifying your email address…
        </FeedbackRow>
      </div>
    );
  }

  if (outcome.kind === "verified") {
    return (
      <div className="auth-status">
        <FeedbackRow tone="success" icon={false} className="auth-feedback">
          Your email address is verified. You can now sign in and use every part of your account.
        </FeedbackRow>
        <Link className="auth-submit auth-link-button" href="/login">
          Continue to sign in
        </Link>
      </div>
    );
  }

  return (
    <div className="auth-status">
      {outcome.kind === "failed" ? (
        <div className="auth-status__failure" role="alert">
          <p className="auth-status__failure-title">{outcome.title}</p>
          <p>{outcome.body}</p>
        </div>
      ) : (
        <p className="auth-hint">
          We sent a verification link to your email address. Open it to activate your account.
          Links stay usable for a day and can only be used once.
        </p>
      )}
      {/* Kept as authored: `Feedback` renders one `<p>` and derives `alert`/`status`, so it can
          neither hold this title/body pair nor express the non-live `note` role. */}
      {!emailDeliveryConfigured ? (
        <p className="auth-feedback auth-feedback--error" role="note">
          Email delivery is not configured, so a new verification link cannot be sent right now.
        </p>
      ) : null}
      <ResendVerificationForm onSent={() => showToast({
        title: "Verification request received",
        description: "If the address needs it, a new link is on its way.",
        variant: "info",
      })} />
    </div>
  );
}

function ResendVerificationForm({ onSent }: { onSent: () => void }) {
  const [email, setEmail] = useState("");
  const [emailError, setEmailError] = useState("");
  const [mode, setMode] = useState<FormMode>("idle");
  const [message, setMessage] = useState("");
  const [cooldownUntil, setCooldownUntil] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const submitting = useRef(false);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const cooldownLeft = Math.max(0, Math.ceil((cooldownUntil - now) / 1000));

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current || cooldownLeft > 0) return;
    const nextEmailError = getEmailError(email);
    setEmailError(nextEmailError);
    if (nextEmailError) return;

    submitting.current = true;
    setMode("busy");
    setMessage("");
    try {
      const result = await authClient.sendVerificationEmail({
        email: email.trim(),
        callbackURL: `${window.location.origin}/verify-email`,
      });
      if (result.error) {
        const code = resolveAuthErrorCode(result.error);
        setMode("error");
        if (code === "RATE_LIMITED") {
          const wait =
            resolveRetryAfterSeconds(result.error) ?? EMAIL_VERIFICATION_RESEND_COOLDOWN_SECONDS;
          setCooldownUntil(Date.now() + wait * 1000);
        }
        setMessage(
          code === "RATE_LIMITED"
            ? "You have asked for too many links. Wait for the countdown and try again."
            : "We could not send a verification email right now. Try again later.",
        );
        return;
      }
      // The response is identical whether the address needs verification or not,
      // so nobody can use this form to discover which accounts exist.
      setMode("success");
      setMessage("If the address needs verification, a new link has been sent.");
      setCooldownUntil(Date.now() + EMAIL_VERIFICATION_RESEND_COOLDOWN_SECONDS * 1000);
      onSent();
    } catch {
      setMode("error");
      setMessage("We could not send a verification email right now. Check your connection.");
    } finally {
      submitting.current = false;
    }
  }

  return (
    <form className="auth-form" method="post" noValidate onSubmit={submit}>
      <EmailField
        id="resend-verification-email"
        value={email}
        error={emailError}
        onChange={(value) => {
          setEmail(value);
          setEmailError("");
        }}
        onBlur={() => setEmailError(email ? getEmailError(email) : "")}
      />
      <Feedback mode={mode} message={message} />
      <SubmitButton busy={mode === "busy"}>Resend verification email</SubmitButton>
      {cooldownLeft > 0 ? <CountdownNote seconds={cooldownLeft} /> : null}
    </form>
  );
}

function CountdownNote({ seconds }: { seconds: number }): ReactNode {
  return (
    <p className="auth-hint" role="status">
      You can request another link in {seconds} second{seconds === 1 ? "" : "s"}.
    </p>
  );
}
