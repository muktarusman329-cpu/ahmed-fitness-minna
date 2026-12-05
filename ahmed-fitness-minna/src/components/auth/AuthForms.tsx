"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { QRCodeSVG } from "qrcode.react";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { authClient } from "@/lib/auth-client";
import {
  getPasswordRequirements,
  getPasswordStrength,
  getPasswordValidationError,
  PASSWORD_MAXIMUM_LENGTH,
} from "@/lib/password-policy";

type FormMode = "idle" | "busy" | "success" | "error";

function Feedback({ mode, message }: { mode: FormMode; message: string }) {
  if (mode === "idle" || !message) return null;
  return (
    <p className={mode === "error" ? "auth-feedback auth-feedback--error" : "auth-feedback"} role={mode === "error" ? "alert" : "status"}>
      {message}
    </p>
  );
}

function useHydrated() {
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);
  return hydrated;
}

function SubmitButton({ busy, children }: { busy: boolean; children: ReactNode }) {
  const hydrated = useHydrated();
  return (
    <button className="auth-submit" type="submit" disabled={busy || !hydrated} aria-busy={busy}>
      {busy ? "Please wait…" : children}
    </button>
  );
}

function getEmailError(email: string): string {
  const normalizedEmail = email.trim();
  if (!normalizedEmail) return "Enter your email address.";
  if (normalizedEmail.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    return "Enter a valid email address.";
  }
  return "";
}

function EmailField({
  id,
  value,
  error,
  onChange,
  onBlur,
}: {
  id: string;
  value: string;
  error: string;
  onChange: (value: string) => void;
  onBlur: () => void;
}) {
  const errorId = `${id}-error`;
  return (
    <div className="auth-field">
      <label className="auth-label" htmlFor={id}>Email address</label>
      <input
        className="auth-input"
        id={id}
        name="email"
        type="email"
        placeholder="you@example.com"
        autoComplete="email"
        maxLength={254}
        required
        value={value}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? errorId : undefined}
        onChange={(event) => onChange(event.currentTarget.value)}
        onBlur={onBlur}
      />
      {error ? <p className="auth-field-error" id={errorId} role="alert">{error}</p> : null}
    </div>
  );
}

function PasswordField({
  id,
  name,
  label,
  value,
  autoComplete,
  error,
  describedBy,
  onChange,
}: {
  id: string;
  name: string;
  label: string;
  value: string;
  autoComplete: string;
  error: string;
  describedBy?: string;
  onChange: (value: string) => void;
}) {
  const [visible, setVisible] = useState(false);
  const errorId = `${id}-error`;
  const descriptionIds = [describedBy, error ? errorId : undefined].filter(Boolean).join(" ");
  return (
    <div className="auth-field">
      <label className="auth-label" htmlFor={id}>{label}</label>
      <div className="auth-password-control">
        <input
          className="auth-input"
          id={id}
          name={name}
          type={visible ? "text" : "password"}
          autoComplete={autoComplete}
          value={value}
          maxLength={PASSWORD_MAXIMUM_LENGTH + 1}
          required
          aria-invalid={Boolean(error)}
          aria-describedby={descriptionIds || undefined}
          onChange={(event) => onChange(event.currentTarget.value)}
        />
        <button
          className="auth-password-toggle"
          type="button"
          aria-label={`${visible ? "Hide" : "Show"} ${label.toLowerCase()}`}
          aria-pressed={visible}
          onClick={() => setVisible((current) => !current)}
        >
          {visible ? "Hide" : "Show"}
        </button>
      </div>
      {error ? <p className="auth-field-error" id={errorId} role="alert">{error}</p> : null}
    </div>
  );
}

function PasswordGuidance({ id, password }: { id: string; password: string }) {
  const strength = getPasswordStrength(password);
  return (
    <div className="auth-password-guidance" id={id}>
      <p className="auth-password-strength">
        <span>Password strength</span>
        <span
          className={`auth-password-strength__value${strength ? ` auth-password-strength__value--${strength.toLowerCase()}` : ""}`}
          aria-live="polite"
        >
          {strength ?? "—"}
        </span>
      </p>
      <ul className="auth-password-requirements" aria-label="Password requirements">
        {getPasswordRequirements(password).map(({ id: requirementId, label, isMet }) => (
          <li
            className={isMet ? "is-met" : ""}
            aria-label={`${label}: ${isMet ? "met" : "not met"}`}
            key={requirementId}
          >
            <span aria-hidden="true">{isMet ? "✓" : "○"}</span>
            {label}
          </li>
        ))}
      </ul>
      <p className="auth-password-policy">
        The existing account policy requires 12–{PASSWORD_MAXIMUM_LENGTH} characters.
      </p>
    </div>
  );
}

export function LoginForm() {
  const router = useRouter();
  const submitting = useRef(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [emailError, setEmailError] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [mode, setMode] = useState<FormMode>("idle");
  const [message, setMessage] = useState("");
  const [requiresTwoFactor, setRequiresTwoFactor] = useState(false);
  const [useBackupCode, setUseBackupCode] = useState(false);

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    const nextEmailError = getEmailError(email);
    const nextPasswordError = password ? "" : "Enter your password.";
    setEmailError(nextEmailError);
    setPasswordError(nextPasswordError);
    if (nextEmailError || nextPasswordError) {
      setMode("idle");
      setMessage("");
      return;
    }

    submitting.current = true;
    setMode("busy");
    setMessage("");
    try {
      const result = await authClient.signIn.email({
        email: email.trim(),
        password,
      });

      if (result.error) {
        setMode("error");
        setMessage("Sign-in failed. Check your email and password, and verify your email address.");
        return;
      }

      const responseData: unknown = result.data;
      if (
        responseData &&
        typeof responseData === "object" &&
        "twoFactorRedirect" in responseData &&
        responseData.twoFactorRedirect === true
      ) {
        setRequiresTwoFactor(true);
        setMode("idle");
        return;
      }

      router.replace("/dashboard");
    } catch {
      setMode("error");
      setMessage("We could not sign you in right now. Check your connection and try again.");
    } finally {
      submitting.current = false;
    }
  }

  async function verifySecondFactor(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    const formData = new FormData(event.currentTarget);
    const code = String(formData.get("code") ?? "").trim();
    if (!code) {
      setMode("error");
      setMessage("Enter your verification code.");
      return;
    }

    submitting.current = true;
    setMode("busy");
    setMessage("");
    try {
      const result = useBackupCode
        ? await authClient.twoFactor.verifyBackupCode({ code })
        : await authClient.twoFactor.verifyTotp({ code });

      if (result.error) {
        setMode("error");
        setMessage("That verification code was not accepted. Try again.");
        return;
      }

      router.replace("/dashboard");
    } catch {
      setMode("error");
      setMessage("We could not verify your code right now. Try again.");
    } finally {
      submitting.current = false;
    }
  }

  return requiresTwoFactor ? (
    <form className="auth-form" method="post" noValidate aria-busy={mode === "busy"} onSubmit={verifySecondFactor}>
      <label className="auth-label" htmlFor="two-factor-code">
        {useBackupCode ? "Backup code" : "Authenticator code"}
      </label>
      <input
        className="auth-input"
        id="two-factor-code"
        name="code"
        autoComplete="one-time-code"
        inputMode="text"
        required
      />
      <Feedback mode={mode} message={message} />
      <SubmitButton busy={mode === "busy"}>Verify and continue</SubmitButton>
      <button
        className="auth-text-button"
        type="button"
        onClick={() => {
          setUseBackupCode((current) => !current);
          setMode("idle");
          setMessage("");
        }}
      >
        {useBackupCode ? "Use an authenticator code" : "Use a backup code"}
      </button>
    </form>
  ) : (
    <form className="auth-form" method="post" noValidate aria-busy={mode === "busy"} onSubmit={signIn}>
      <EmailField
        id="login-email"
        value={email}
        error={emailError}
        onChange={(value) => {
          setEmail(value);
          setEmailError("");
          setMessage("");
        }}
        onBlur={() => setEmailError(email ? getEmailError(email) : "")}
      />
      <PasswordField
        id="login-password"
        name="password"
        label="Password"
        value={password}
        autoComplete="current-password"
        error={passwordError}
        onChange={(value) => {
          setPassword(value);
          setPasswordError("");
          setMessage("");
        }}
      />
      <div className="auth-form__inline">
        <Link href="/forgot-password">Forgot password?</Link>
      </div>
      <Feedback mode={mode} message={message} />
      <SubmitButton busy={mode === "busy"}>Sign in</SubmitButton>
    </form>
  );
}

export function RegisterForm({ redirectTo = "/dashboard" }: { redirectTo?: string }) {
  const router = useRouter();
  const submitting = useRef(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [attempted, setAttempted] = useState(false);
  const [nameError, setNameError] = useState("");
  const [emailError, setEmailError] = useState("");
  const [mode, setMode] = useState<FormMode>("idle");
  const [message, setMessage] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    setAttempted(true);
    const nextNameError = name.trim().length < 2
      ? "Enter your full name."
      : name.trim().length > 80
        ? "Use a name with no more than 80 characters."
        : "";
    const nextEmailError = getEmailError(email);
    const nextPasswordError = getPasswordValidationError(password);
    const nextConfirmationError = !confirmation
      ? "Confirm your password."
      : confirmation !== password
        ? "Passwords do not match."
        : "";
    setNameError(nextNameError);
    setEmailError(nextEmailError);
    setMode("busy");
    setMessage("");
    if (nextNameError || nextEmailError || nextPasswordError || nextConfirmationError) {
      setMode("idle");
      return;
    }

    submitting.current = true;
    try {
      const result = await authClient.signUp.email({
        name: name.trim(),
        email: email.trim(),
        password,
        callbackURL: `${window.location.origin}${redirectTo}`,
      });

      if (result.error) {
        setMode("error");
        setMessage("We could not start registration. Check your details and try again.");
        return;
      }
      setMode("success");
      setMessage("Your account is ready. Taking you to your account.");
      router.replace(redirectTo);
    } catch {
      setMode("error");
      setMessage("We could not start registration right now. Check your connection and try again.");
    } finally {
      submitting.current = false;
    }
  }

  const passwordError = attempted ? getPasswordValidationError(password) ?? "" : "";
  const confirmationError = attempted
    ? !confirmation
      ? "Confirm your password."
      : confirmation !== password
        ? "Passwords do not match."
        : ""
    : confirmation && confirmation !== password
      ? "Passwords do not match."
      : "";

  return (
    <form className="auth-form" method="post" noValidate aria-busy={mode === "busy"} onSubmit={submit}>
      <div className="auth-field">
        <label className="auth-label" htmlFor="register-name">Full name</label>
        <input
          className="auth-input"
          id="register-name"
          name="name"
          placeholder="Your full name"
          autoComplete="name"
          minLength={2}
          maxLength={80}
          required
          value={name}
          aria-invalid={Boolean(nameError)}
          aria-describedby={nameError ? "register-name-error" : undefined}
          onChange={(event) => {
            setName(event.currentTarget.value);
            setNameError("");
          }}
          onBlur={() => {
            if (name && name.trim().length < 2) setNameError("Enter your full name.");
          }}
        />
        {nameError ? <p className="auth-field-error" id="register-name-error" role="alert">{nameError}</p> : null}
      </div>
      <EmailField
        id="register-email"
        value={email}
        error={emailError}
        onChange={(value) => {
          setEmail(value);
          setEmailError("");
        }}
        onBlur={() => setEmailError(email ? getEmailError(email) : "")}
      />
      <PasswordField
        id="register-password"
        name="password"
        label="Password"
        value={password}
        autoComplete="new-password"
        error={passwordError}
        describedBy="register-password-guidance"
        onChange={setPassword}
      />
      <PasswordGuidance id="register-password-guidance" password={password} />
      <PasswordField
        id="register-confirm-password"
        name="confirmPassword"
        label="Confirm password"
        value={confirmation}
        autoComplete="new-password"
        error={confirmationError}
        onChange={setConfirmation}
      />
      <p className="auth-hint">Your account is created with member access only.</p>
      <Feedback mode={mode} message={message} />
      <SubmitButton busy={mode === "busy"}>Create member account</SubmitButton>
    </form>
  );
}

export function ForgotPasswordForm({
  emailDeliveryConfigured,
}: {
  emailDeliveryConfigured: boolean;
}) {
  const submitting = useRef(false);
  const [email, setEmail] = useState("");
  const [emailError, setEmailError] = useState("");
  const [mode, setMode] = useState<FormMode>("idle");
  const [message, setMessage] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    const nextEmailError = getEmailError(email);
    setEmailError(nextEmailError);
    if (nextEmailError) return;

    submitting.current = true;
    setMode("busy");
    setMessage("");
    try {
      const result = await authClient.requestPasswordReset({
        email: email.trim(),
        redirectTo: `${window.location.origin}/reset-password`,
      });

      if (result.error) {
        setMode("error");
        setMessage("We could not send a reset email right now. Try again later.");
        return;
      }
      setMode("success");
      setMessage("If an account matches that address, a password reset email has been sent.");
    } catch {
      setMode("error");
      setMessage("We could not send a reset email right now. Check your connection and try again.");
    } finally {
      submitting.current = false;
    }
  }

  return (
    <form className="auth-form" method="post" noValidate aria-busy={mode === "busy"} onSubmit={submit}>
      {!emailDeliveryConfigured ? (
        <p className="auth-feedback auth-feedback--error" role="note">
          Password reset links cannot be delivered until an email provider is configured.
        </p>
      ) : null}
      <EmailField
        id="recovery-email"
        value={email}
        error={emailError}
        onChange={(value) => {
          setEmail(value);
          setEmailError("");
        }}
        onBlur={() => setEmailError(email ? getEmailError(email) : "")}
      />
      <Feedback mode={mode} message={message} />
      <SubmitButton busy={mode === "busy"}>Send reset link</SubmitButton>
    </form>
  );
}

export function ResetPasswordForm({ token, invalidToken }: { token?: string; invalidToken: boolean }) {
  const router = useRouter();
  const submitting = useRef(false);
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [attempted, setAttempted] = useState(false);
  const [mode, setMode] = useState<FormMode>(invalidToken || !token ? "error" : "idle");
  const [message, setMessage] = useState(
    invalidToken || !token ? "This password reset link is invalid or has expired. Request a new one." : "",
  );

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current || !token || invalidToken) return;
    setAttempted(true);
    const passwordError = getPasswordValidationError(password);
    const confirmationError = !confirmation
      ? "Confirm your password."
      : confirmation !== password
        ? "Passwords do not match."
        : "";
    if (passwordError || confirmationError) return;

    submitting.current = true;
    setMode("busy");
    setMessage("");
    try {
      const result = await authClient.resetPassword({ newPassword: password, token });
      if (result.error) {
        setMode("error");
        setMessage("This link could not be used. Request a new password reset email.");
        return;
      }
      setMode("success");
      setMessage("Your password has been updated. Sign in with your new password.");
      router.refresh();
    } catch {
      setMode("error");
      setMessage("We could not update your password right now. Check your connection and try again.");
    } finally {
      submitting.current = false;
    }
  }

  const passwordError = attempted ? getPasswordValidationError(password) ?? "" : "";
  const confirmationError = attempted
    ? !confirmation
      ? "Confirm your password."
      : confirmation !== password
        ? "Passwords do not match."
        : ""
    : confirmation && confirmation !== password
      ? "Passwords do not match."
      : "";

  return (
    <form className="auth-form" method="post" noValidate aria-busy={mode === "busy"} onSubmit={submit}>
      {token && !invalidToken ? (
        <>
          <PasswordField
            id="reset-password"
            name="password"
            label="New password"
            value={password}
            autoComplete="new-password"
            error={passwordError}
            describedBy="reset-password-guidance"
            onChange={setPassword}
          />
          <PasswordGuidance id="reset-password-guidance" password={password} />
          <PasswordField
            id="reset-confirm-password"
            name="confirmPassword"
            label="Confirm password"
            value={confirmation}
            autoComplete="new-password"
            error={confirmationError}
            onChange={setConfirmation}
          />
          <Feedback mode={mode} message={message} />
          <SubmitButton busy={mode === "busy"}>Update password</SubmitButton>
        </>
      ) : <Feedback mode={mode} message={message} />}
    </form>
  );
}

export function VerificationForm() {
  const [mode, setMode] = useState<FormMode>("idle");
  const [message, setMessage] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMode("busy");
    setMessage("");
    const formData = new FormData(event.currentTarget);
    const result = await authClient.sendVerificationEmail({
      email: String(formData.get("email") ?? "").trim(),
      callbackURL: `${window.location.origin}/verify-email`,
    });
    if (result.error) {
      setMode("error");
      setMessage("We could not send a verification email right now. Try again later.");
      return;
    }
    setMode("success");
    setMessage("If the address needs verification, a new link has been sent.");
  }

  return (
    <form className="auth-form" method="post" onSubmit={submit}>
      <label className="auth-label" htmlFor="verification-email">Email address</label>
      <input className="auth-input" id="verification-email" name="email" type="email" autoComplete="email" required />
      <Feedback mode={mode} message={message} />
      <SubmitButton busy={mode === "busy"}>Resend verification email</SubmitButton>
    </form>
  );
}

export function MfaSetupForm({ appName }: { appName: string }) {
  const [mode, setMode] = useState<FormMode>("idle");
  const [message, setMessage] = useState("");
  const [setup, setSetup] = useState<{ uri: string; backupCodes: string[] } | null>(null);

  async function beginSetup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMode("busy");
    setMessage("");
    const formData = new FormData(event.currentTarget);
    const result = await authClient.twoFactor.enable({
      password: String(formData.get("password") ?? ""),
      method: "totp",
      issuer: appName,
    });
    if (result.error || !result.data || result.data.method !== "totp") {
      setMode("error");
      setMessage("We could not start authenticator setup. Check your password and try again.");
      return;
    }
    setSetup({ uri: result.data.totpURI, backupCodes: result.data.backupCodes });
    setMode("idle");
  }

  async function confirmSetup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMode("busy");
    setMessage("");
    const formData = new FormData(event.currentTarget);
    const result = await authClient.twoFactor.verifyTotp({
      code: String(formData.get("code") ?? "").trim(),
    });
    if (result.error) {
      setMode("error");
      setMessage("That code was not accepted. Check your authenticator and try again.");
      return;
    }
    setMode("success");
    setMessage("Multi-factor authentication is enabled. Save your backup codes before leaving.");
  }

  return setup ? (
    <div className="auth-form">
      <div className="auth-qr">
        <QRCodeSVG value={setup.uri} size={208} level="M" includeMargin />
      </div>
      <p className="auth-hint">Scan this code in an authenticator app, then enter the current six-digit code.</p>
      <form className="auth-form" method="post" onSubmit={confirmSetup}>
        <label className="auth-label" htmlFor="setup-totp-code">Authenticator code</label>
        <input className="auth-input" id="setup-totp-code" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" required />
        <Feedback mode={mode} message={message} />
        <SubmitButton busy={mode === "busy"}>Confirm authenticator</SubmitButton>
      </form>
      {mode === "success" ? (
        <div className="auth-backup-codes">
          <h2>One-time backup codes</h2>
          <p>Store these somewhere private. Each code can be used once if you lose access to your authenticator.</p>
          <ul>{setup.backupCodes.map((code) => <li key={code}>{code}</li>)}</ul>
          <Link className="auth-text-link" href="/admin">Continue to admin</Link>
        </div>
      ) : null}
    </div>
  ) : (
    <form className="auth-form" method="post" onSubmit={beginSetup}>
      <p className="auth-hint">An authenticator app is required for owner and administrator access.</p>
      <label className="auth-label" htmlFor="mfa-password">Confirm your password</label>
      <input className="auth-input" id="mfa-password" name="password" type="password" autoComplete="current-password" required />
      <Feedback mode={mode} message={message} />
      <SubmitButton busy={mode === "busy"}>Set up authenticator</SubmitButton>
    </form>
  );
}
