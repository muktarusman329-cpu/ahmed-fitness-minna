"use client";

import {
  useEffect,
  useRef,
  useState,
  type ClipboardEvent,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import { authClient } from "@/lib/auth-client";
import { useToast } from "@/components/ui/ToastProvider";
import { Button } from "@/components/ui/Button";
import { Feedback, SubmitButton, type FormMode } from "@/components/auth/FormBits";
import { resolveAuthErrorCode, resolveRetryAfterSeconds } from "@/lib/auth-error";
import {
  EMAIL_OTP_DIGITS,
  EMAIL_OTP_LIFETIME_MINUTES,
  EMAIL_OTP_MAX_SENDS_PER_CHALLENGE,
  EMAIL_OTP_RESEND_COOLDOWN_SECONDS,
} from "@/lib/auth-config";

type CodeState = "none" | "live" | "spent";

function formatCountdown(seconds: number): string {
  const safe = Math.max(0, seconds);
  return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, "0")}`;
}

/**
 * Delivery limits, attempt counts and expiry are all enforced by the server;
 * the timers here only tell the visitor how long to wait before the next
 * request would be refused. A code is never accepted on the client alone.
 */
export function EmailCodeForm({
  onVerified,
  onUseAuthenticator,
  onRestart,
}: {
  onVerified: () => void;
  onUseAuthenticator: () => void;
  onRestart: () => void;
}) {
  const { showToast } = useToast();
  const started = useRef(false);
  const inputs = useRef<Array<HTMLInputElement | null>>([]);
  const [digits, setDigits] = useState<string[]>(() => Array(EMAIL_OTP_DIGITS).fill(""));
  const [sending, setSending] = useState(true);
  const [verifying, setVerifying] = useState(false);
  const [mode, setMode] = useState<FormMode>("idle");
  const [message, setMessage] = useState("");
  const [codeState, setCodeState] = useState<CodeState>("none");
  const [expiresAt, setExpiresAt] = useState(0);
  const [cooldownUntil, setCooldownUntil] = useState(0);
  const [sendsLeft, setSendsLeft] = useState(EMAIL_OTP_MAX_SENDS_PER_CHALLENGE);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const secondsLeft = Math.max(0, Math.ceil((expiresAt - now) / 1000));
  const cooldownLeft = Math.max(0, Math.ceil((cooldownUntil - now) / 1000));
  const live = codeState === "live" && secondsLeft > 0;
  const busy = sending || verifying;
  const canResend = sendsLeft > 0 && cooldownLeft === 0 && !busy;

  // The delivery happens as soon as the challenge screen opens, and `started`
  // keeps it to one send even when React mounts the tree twice in development.
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void authClient.twoFactor
      .sendOtp()
      .then(handleSendResult, () => {
        setSending(false);
        setMode("error");
        setMessage("We could not send a code to your email. Check your connection and try again.");
      });
    // The handlers only touch state setters and refs, so the send stays a
    // single mount-time delivery regardless of how often the tree re-renders.
    /* eslint-disable-next-line react-hooks/exhaustive-deps */
  }, []);

  function applySendFailure(code: ReturnType<typeof resolveAuthErrorCode>, error: unknown) {
    if (code === "RATE_LIMITED") {
      const wait = resolveRetryAfterSeconds(error) ?? EMAIL_OTP_RESEND_COOLDOWN_SECONDS;
      setCooldownUntil(Date.now() + wait * 1000);
    }
    setCodeState("none");
    setMode("error");
    if (code === "OTP_NOT_CONFIGURED") {
      setMessage("Email codes are unavailable right now. Use an authenticator app instead.");
    } else if (code === "MFA_METHOD_NOT_ALLOWED") {
      setMessage("This account uses an authenticator app. Continue with your app instead.");
    } else if (code === "RATE_LIMITED") {
      setMessage("You have requested codes too quickly. Wait for the countdown and try again.");
    } else {
      setMessage("We could not send a code to your email. Try again in a moment.");
    }
  }

  function handleSendResult(result: { error?: unknown }) {
    setSending(false);
    if (result.error) {
      applySendFailure(resolveAuthErrorCode(result.error), result.error);
      return;
    }
    applySendSuccess();
  }

  function applySendSuccess() {
    setDigits(Array(EMAIL_OTP_DIGITS).fill(""));
    setSendsLeft((current) => Math.max(0, current - 1));
    setCooldownUntil(Date.now() + EMAIL_OTP_RESEND_COOLDOWN_SECONDS * 1000);
    setExpiresAt(Date.now() + EMAIL_OTP_LIFETIME_MINUTES * 60_000);
    setCodeState("live");
    inputs.current[0]?.focus();
  }

  async function resendCode() {
    if (!canResend) return;
    setSending(true);
    setMode("idle");
    setMessage("");
    const result = await authClient.twoFactor
      .sendOtp()
      .catch(() => ({ error: { message: "network unavailable" } }));
    setSending(false);
    if (result.error) {
      applySendFailure(resolveAuthErrorCode(result.error), result.error);
      return;
    }
    applySendSuccess();
    showToast({
      title: "New code sent",
      description: "Check your inbox for the six-digit code.",
      variant: "info",
    });
  }

  function setDigit(index: number, value: string) {
    setDigits((current) => {
      const next = [...current];
      next[index] = value;
      return next;
    });
  }

  function handleChange(index: number, raw: string) {
    const entered = raw.replace(/\D/g, "");
    if (!entered) {
      setDigit(index, "");
      return;
    }
    // Browsers paste or autofill a whole code into the focused field, so the
    // digits are spread forward from wherever the entry started.
    setDigits((current) => {
      const next = [...current];
      let cursor = index;
      for (const char of entered.slice(0, EMAIL_OTP_DIGITS - index)) {
        next[cursor] = char;
        cursor += 1;
      }
      queueMicrotask(() => inputs.current[Math.min(cursor, EMAIL_OTP_DIGITS - 1)]?.focus());
      return next;
    });
  }

  function handleKeyDown(index: number, event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Backspace" && !digits[index] && index > 0) {
      event.preventDefault();
      setDigit(index - 1, "");
      inputs.current[index - 1]?.focus();
      return;
    }
    if (event.key === "ArrowLeft" && index > 0) {
      event.preventDefault();
      inputs.current[index - 1]?.focus();
      return;
    }
    if (event.key === "ArrowRight" && index < EMAIL_OTP_DIGITS - 1) {
      event.preventDefault();
      inputs.current[index + 1]?.focus();
    }
  }

  function handlePaste(event: ClipboardEvent<HTMLInputElement>) {
    event.preventDefault();
    handleChange(0, event.clipboardData.getData("text"));
  }

  async function verify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !live) return;
    const code = digits.join("");
    if (code.length !== EMAIL_OTP_DIGITS) {
      setMode("error");
      setMessage("Enter all six digits of the code.");
      return;
    }

    setVerifying(true);
    setMode("idle");
    setMessage("");
    const result = await authClient.twoFactor
      .verifyOtp({ code })
      .catch(() => ({ error: { message: "network unavailable" } }));
    setVerifying(false);
    if (result.error) {
      const errorCode = resolveAuthErrorCode(result.error);
      setDigits(Array(EMAIL_OTP_DIGITS).fill(""));
      inputs.current[0]?.focus();
      setMode("error");
      if (errorCode === "INVALID_TWO_FACTOR_COOKIE") {
        setCodeState("spent");
        setMessage("This sign-in attempt has expired. Please sign in again.");
        onRestart();
        return;
      }
      if (errorCode === "OTP_HAS_EXPIRED") {
        setCodeState("spent");
        setMessage("That code has expired. Request a new one.");
        return;
      }
      if (errorCode === "TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE") {
        setCodeState("spent");
        setMessage("Too many attempts with this code. Request a new one to continue.");
        return;
      }
      if (errorCode === "RATE_LIMITED") {
        const wait =
          resolveRetryAfterSeconds(result.error) ?? EMAIL_OTP_RESEND_COOLDOWN_SECONDS;
        setCooldownUntil(Date.now() + wait * 1000);
        setMessage("Too many attempts. Wait for the countdown before trying again.");
        return;
      }
      setMessage(
        errorCode === "INVALID_CODE"
          ? "That code is not correct. Check your email and try again."
          : "We could not check your code right now. Try again in a moment.",
      );
      return;
    }
    showToast({ title: "Signed in", variant: "success" });
    onVerified();
  }

  const meterLabel =
    codeState === "spent"
      ? "Code no longer valid"
      : !live
        ? "No active code"
        : `Expires in ${formatCountdown(secondsLeft)}`;

  return (
    <div className="auth-otp">
      <form className="auth-form" method="post" noValidate aria-busy={busy} onSubmit={verify}>
        <p className="auth-hint">
          {sending
            ? "Sending a six-digit code to your verified email address…"
            : `Enter the six-digit code below. It works once and lasts ${EMAIL_OTP_LIFETIME_MINUTES} minutes.`}
        </p>
        <div className="auth-otp__digits" role="group" aria-label="Six-digit sign-in code">
          {digits.map((digit, index) => (
            <input
              key={index}
              ref={(node) => {
                inputs.current[index] = node;
              }}
              className="auth-otp__digit"
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              autoComplete={index === 0 ? "one-time-code" : "off"}
              aria-label={`Digit ${index + 1} of ${EMAIL_OTP_DIGITS}`}
              maxLength={1}
              value={digit}
              disabled={!live || busy}
              onChange={(event) => handleChange(index, event.currentTarget.value)}
              onKeyDown={(event) => handleKeyDown(index, event)}
              onPaste={handlePaste}
            />
          ))}
        </div>
        <p className="auth-otp__meter">
          <span role="timer">{meterLabel}</span>
          <span>{sendsLeft > 0 ? `${sendsLeft} resend${sendsLeft === 1 ? "" : "s"} left` : "No resends left"}</span>
        </p>
        <Feedback mode={mode} message={message} />
        <SubmitButton busy={busy}>Verify and continue</SubmitButton>
        <Button
          variant="link"
          className="auth-text-button"
          type="button"
          disabled={!canResend}
          onClick={() => void resendCode()}
        >
          {cooldownLeft > 0 ? `Send a new code in ${cooldownLeft}s` : "Send a new code"}
        </Button>
        <Button variant="link" className="auth-text-button" type="button" onClick={onUseAuthenticator}>
          Use an authenticator or backup code
        </Button>
      </form>
    </div>
  );
}
