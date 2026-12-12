"use client";

import Link from "next/link";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { authClient } from "@/lib/auth-client";
import { Button } from "@/components/ui/Button";
import { TextInput } from "@/components/ui/TextInput";
import { fieldIds } from "@/components/ui/Field";
import { useToast } from "@/components/ui/ToastProvider";
import { GoogleAuthButton } from "@/components/auth/GoogleAuthButton";
import { EmailCodeForm } from "@/components/auth/EmailCodeForm";
import {
  EmailField,
  Feedback,
  SubmitButton,
  getEmailError,
  type FormMode,
} from "@/components/auth/FormBits";
import { resolveAuthErrorCode, resolveRetryAfterSeconds, type AuthErrorCode } from "@/lib/auth-error";
import { EMAIL_VERIFICATION_RESEND_COOLDOWN_SECONDS } from "@/lib/auth-config";
import { PRICING_DISCOUNT_BASIS_POINTS, formatDiscountPercent } from "@/lib/pricing";
import {
  getPasswordRequirements,
  getPasswordStrength,
  getPasswordValidationError,
  PASSWORD_MAXIMUM_LENGTH,
} from "@/lib/password-policy";

// The QR renderer is only reached by authenticator setup, so keep it out of the
// sign-in bundles where it previously accounted for most of the extra payload.
const QRCodeSVG = dynamic(() => import("qrcode.react").then((module) => module.QRCodeSVG), {
  ssr: false,
  loading: () => <div className="auth-qr__placeholder" aria-hidden="true" />,
});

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
  /* The control sits inside `.auth-password-control` for the toggle, so it keeps its own
     error wiring; `fieldIds()` keeps those ids identical to the ones `Field` would emit. */
  const { errorId } = fieldIds(id);
  return (
    <div className="auth-field">
      <label className="auth-label" htmlFor={id}>{label}</label>
      <div className="auth-password-control">
        <TextInput
          className="auth-input"
          id={id}
          name={name}
          type={visible ? "text" : "password"}
          autoComplete={autoComplete}
          value={value}
          maxLength={PASSWORD_MAXIMUM_LENGTH + 1}
          required
          error={error}
          describedBy={describedBy}
          onChange={(event) => onChange(event.currentTarget.value)}
        />
        {/* Documented exception to rule 1: the toggle is absolutely positioned inside
            `.auth-password-control`, so it keeps its raw button, label and pressed state. */}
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
    </div>
  );
}

export function LoginForm({
  googleEnabled = false,
  oauthError = null,
}: {
  googleEnabled?: boolean;
  oauthError?: string | null;
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const submitting = useRef(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [emailError, setEmailError] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [mode, setMode] = useState<FormMode>("idle");
  const [message, setMessage] = useState("");
  const [secondFactorMethods, setSecondFactorMethods] = useState<string[] | null>(null);
  const [verificationPending, setVerificationPending] = useState(false);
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
        if (resolveAuthErrorCode(result.error) === "EMAIL_NOT_VERIFIED") {
          setVerificationPending(true);
          setMessage("Your email address is not verified yet. Open the link we sent you.");
          showToast({
            title: "Verify your email",
            description: "Sign-in stays locked until you confirm your address.",
            variant: "warning",
          });
          return;
        }
        setMessage("Sign-in failed. Check your email and password, and verify your email address.");
        showToast({ title: "Sign in failed", description: "Check your details and try again.", variant: "error" });
        return;
      }

      const responseData: unknown = result.data;
      if (
        responseData &&
        typeof responseData === "object" &&
        "twoFactorRedirect" in responseData &&
        responseData.twoFactorRedirect === true
      ) {
        const advertised = (responseData as { twoFactorMethods?: unknown }).twoFactorMethods;
        setSecondFactorMethods(Array.isArray(advertised) ? advertised.map(String) : []);
        setMode("idle");
        return;
      }

      showToast({ title: "Signed in", variant: "success" });
      router.replace("/dashboard");
    } catch {
      setMode("error");
      setMessage("We could not sign you in right now. Check your connection and try again.");
      showToast({ title: "Sign in unavailable", description: "Check your connection and try again.", variant: "error" });
    } finally {
      submitting.current = false;
    }
  }

  /**
   * Better Auth advertises email codes whenever the mailer is configured, so a
   * member and a staff account both receive `["totp","otp"]` once an
   * authenticator is enrolled. The authenticator always wins: codes are refused
   * for privileged accounts server-side, and a member with a real authenticator
   * should not be nudged onto the weaker factor.
   */
  const useEmailCode =
    secondFactorMethods !== null &&
    secondFactorMethods.includes("otp") &&
    !secondFactorMethods.includes("totp");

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
        showToast({ title: "Code not accepted", description: "Check the code and try again.", variant: "error" });
        return;
      }

      showToast({ title: "Signed in", variant: "success" });
      router.replace("/dashboard");
    } catch {
      setMode("error");
      setMessage("We could not verify your code right now. Try again.");
      showToast({ title: "Verification unavailable", description: "Try again in a moment.", variant: "error" });
    } finally {
      submitting.current = false;
    }
  }

  function backToCredentials() {
    setSecondFactorMethods(null);
    setUseBackupCode(false);
    setMode("idle");
    setMessage("");
    setPassword("");
  }

  return secondFactorMethods !== null ? (
    useEmailCode ? (
      <EmailCodeForm
        onVerified={() => router.replace("/dashboard")}
        onUseAuthenticator={() => {
          setSecondFactorMethods(["totp"]);
          setMode("idle");
          setMessage("");
        }}
        onRestart={backToCredentials}
      />
    ) : (
      <form className="auth-form" method="post" noValidate aria-busy={mode === "busy"} onSubmit={verifySecondFactor}>
        <label className="auth-label" htmlFor="two-factor-code">
          {useBackupCode ? "Backup code" : "Authenticator code"}
        </label>
        <TextInput
          className="auth-input"
          id="two-factor-code"
          name="code"
          autoComplete="one-time-code"
          inputMode="text"
          required
        />
        <Feedback mode={mode} message={message} />
        <SubmitButton busy={mode === "busy"}>Verify and continue</SubmitButton>
        <Button
          variant="link"
          className="auth-text-button"
          type="button"
          onClick={() => {
            setUseBackupCode((current) => !current);
            setMode("idle");
            setMessage("");
          }}
        >
          {useBackupCode ? "Use an authenticator code" : "Use a backup code"}
        </Button>
        <Button variant="link" className="auth-text-button" type="button" onClick={backToCredentials}>
          Use a different account
        </Button>
      </form>
    )
  ) : (
    <form className="auth-form" method="post" noValidate aria-busy={mode === "busy"} onSubmit={signIn}>
      <GoogleAuthButton
        enabled={googleEnabled}
        callbackPath="/dashboard"
        errorPath="/login"
        initialError={oauthError}
      />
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
      {verificationPending ? (
        <p className="auth-hint">
          <Link href="/verify-email">Open or resend your verification email</Link>.
        </p>
      ) : null}
      <SubmitButton busy={mode === "busy"}>Sign in</SubmitButton>
    </form>
  );
}

type RegisterStep = "details" | "password" | "verify";

const REGISTER_STEPS: RegisterStep[] = ["details", "password", "verify"];

function nameValidationError(value: string): string {
  const trimmed = value.trim();
  if (trimmed.length < 2) return "Enter your full name.";
  if (trimmed.length > 80) return "Use a name with no more than 80 characters.";
  return "";
}

function confirmationValidationError(password: string, confirmation: string): string {
  if (!confirmation) return "Confirm your password.";
  return confirmation !== password ? "Passwords do not match." : "";
}

/** Quiet orientation for a three-step flow: which step, and how far through it. */
function StepMeter({ step }: { step: RegisterStep }) {
  const index = REGISTER_STEPS.indexOf(step);
  return (
    <p className="auth-steps" role="status">
      <span>
        Step {index + 1} of {REGISTER_STEPS.length}
      </span>
      <span className="auth-steps__bars" aria-hidden="true">
        {REGISTER_STEPS.map((entry, position) => (
          <span key={entry} className={position <= index ? "auth-steps__bar is-current" : "auth-steps__bar"} />
        ))}
      </span>
    </p>
  );
}

/**
 * Resending reuses the existing verification-mail endpoint and its server-side limits; the
 * countdown only tells the visitor when another request would be refused.
 */
function ResendVerificationButton({ email }: { email: string }) {
  const { showToast } = useToast();
  const [sending, setSending] = useState(false);
  const [cooldownUntil, setCooldownUntil] = useState(0);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const cooldownLeft = Math.max(0, Math.ceil((cooldownUntil - now) / 1000));

  async function resend() {
    if (sending || cooldownLeft > 0) return;
    setSending(true);
    try {
      const result = await authClient.sendVerificationEmail({
        email: email.trim(),
        callbackURL: `${window.location.origin}/verify-email`,
      });
      if (result.error) {
        const code = resolveAuthErrorCode(result.error);
        const wait =
          code === "RATE_LIMITED"
            ? resolveRetryAfterSeconds(result.error) ?? EMAIL_VERIFICATION_RESEND_COOLDOWN_SECONDS
            : 0;
        if (wait) setCooldownUntil(Date.now() + wait * 1000);
        showToast({
          title: "The link could not be resent",
          description:
            code === "RATE_LIMITED"
              ? "Wait for the countdown, then try again."
              : "Check your connection and try again.",
          variant: "error",
        });
        return;
      }
      setCooldownUntil(Date.now() + EMAIL_VERIFICATION_RESEND_COOLDOWN_SECONDS * 1000);
      showToast({
        title: "New link sent",
        description: `Check ${email.trim()} for the verification link.`,
        variant: "info",
      });
    } catch {
      showToast({
        title: "The link could not be resent",
        description: "Check your connection and try again.",
        variant: "error",
      });
    } finally {
      setSending(false);
    }
  }

  return (
    <Button
      variant="link"
      className="auth-text-button"
      type="button"
      disabled={sending || cooldownLeft > 0}
      onClick={() => void resend()}
    >
      {sending ? "Sending…" : cooldownLeft > 0 ? `Send a new link in ${cooldownLeft}s` : "Resend the link"}
    </Button>
  );
}

/**
 * The single offer line under the student declaration. Kept as a named copy function, like
 * `enrolmentFailureCopy`, so both tiers stay assertable without a browser: a static render only
 * ever shows the box unticked. The wording is state-dependent on purpose — naming both
 * percentages at once made the visitor work out which one was theirs.
 */
export function studentOfferCopy(student: boolean): string {
  return student
    ? `${formatDiscountPercent(PRICING_DISCOUNT_BASIS_POINTS.student)} off your membership.`
    : `${formatDiscountPercent(PRICING_DISCOUNT_BASIS_POINTS["new-member"])} off your first membership.`;
}

export function RegisterForm({
  redirectTo = "/dashboard",
  googleEnabled = false,
  oauthError = null,
}: {
  redirectTo?: string;
  googleEnabled?: boolean;
  oauthError?: string | null;
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const submitting = useRef(false);
  const [step, setStep] = useState<RegisterStep>("details");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [student, setStudent] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const [nameError, setNameError] = useState("");
  const [emailError, setEmailError] = useState("");
  const [mode, setMode] = useState<FormMode>("idle");
  const [message, setMessage] = useState("");

  /**
   * Step 1 only checks what it collects. The name and address stay in state, so going back
   * keeps them and Continue never has to be re-typed.
   */
  function continueFromDetails(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextNameError = nameValidationError(name);
    const nextEmailError = getEmailError(email);
    setNameError(nextNameError);
    setEmailError(nextEmailError);
    if (nextNameError || nextEmailError) return;
    setMode("idle");
    setMessage("");
    setStep("password");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    setAttempted(true);
    const nextPasswordError = getPasswordValidationError(password);
    const nextConfirmationError = confirmationValidationError(password, confirmation);
    setMode("busy");
    setMessage("");
    if (nextPasswordError || nextConfirmationError) {
      setMode("idle");
      return;
    }

    submitting.current = true;
    try {
      /*
       * `student` is the sign-up-only additional field declared in src/lib/auth.ts. It travels in the
       * same request as the credentials, so the account type is fixed at creation and no later form
       * can raise it. The client is not typed from the server config, so the body is built in a
       * variable rather than an inline literal.
       */
      const signUpBody = {
        name: name.trim(),
        email: email.trim(),
        password,
        callbackURL: `${window.location.origin}${redirectTo}`,
        student,
      };
      const result = await authClient.signUp.email(signUpBody);

      if (result.error) {
        setMode("error");
        setMessage("We could not start registration. Check your details and try again.");
        showToast({ title: "Registration could not start", description: "Check your details and try again.", variant: "error" });
        return;
      }

      /*
       * Better Auth withholds the session token when a verification email is
       * required, so `token === null` is the signal to stop and send the
       * visitor to the verification screen instead of into the workspace.
       */
      if ((result.data as { token?: unknown } | null)?.token === null) {
        setMode("success");
        setMessage("Almost there. We sent a verification link to your email address.");
        showToast({
          title: "Confirm your email",
          description: "Open the verification link to activate your account.",
          variant: "info",
        });
        setStep("verify");
        return;
      }

      setMode("success");
      setMessage("Your account is ready. Taking you to your account.");
      showToast({ title: "Account created", description: "Your member account is ready.", variant: "success" });
      router.replace(redirectTo);
    } catch {
      setMode("error");
      setMessage("We could not start registration right now. Check your connection and try again.");
      showToast({ title: "Registration unavailable", description: "Check your connection and try again.", variant: "error" });
    } finally {
      submitting.current = false;
    }
  }

  const passwordError = attempted ? getPasswordValidationError(password) ?? "" : "";
  const confirmationError = attempted
    ? confirmationValidationError(password, confirmation)
    : confirmation && confirmation !== password
      ? "Passwords do not match."
      : "";
  /* The id `Field` would mint for this control, reused so the error stays announced. */
  const nameErrorId = fieldIds("register-name").errorId;

  if (step === "verify") {
    return (
      <div className="auth-verify">
        <StepMeter step="verify" />
        <h2 className="auth-verify__title">Check your email</h2>
        <p className="auth-hint">
          We sent a verification link to <strong>{email.trim()}</strong>. It stays usable for a day and
          can only be used once.
        </p>
        <Feedback mode={mode} message={message} />
        <ResendVerificationButton email={email} />
        <Link className="auth-submit auth-link-button" href="/verify-email">
          Open the verification page
        </Link>
      </div>
    );
  }

  const detailsStep = (
    <>
      <GoogleAuthButton
        enabled={googleEnabled}
        callbackPath={redirectTo}
        errorPath="/register"
        initialError={oauthError}
      />
      <div className="auth-field">
        <label className="auth-label" htmlFor="register-name">Full name</label>
        <TextInput
          className="auth-input"
          id="register-name"
          name="name"
          placeholder="Your full name"
          autoComplete="name"
          minLength={2}
          maxLength={80}
          required
          value={name}
          error={nameError}
          onChange={(event) => {
            setName(event.currentTarget.value);
            setNameError("");
          }}
          onBlur={() => {
            if (name && nameValidationError(name)) setNameError(nameValidationError(name));
          }}
        />
        {nameError ? <p className="auth-field-error" id={nameErrorId} role="alert">{nameError}</p> : null}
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
      {/*
       * The account type is collected once, here, because it is what the discount is decided from.
       * The business rule is unchanged — student gets the student tier, anyone else gets the
       * new-member tier, never both — and the value still travels only as this checkbox, which the
       * server reads from the account record rather than from anything the request claims.
       */}
      <label className="auth-choice">
        <input
          className="auth-choice__input"
          type="checkbox"
          name="studentAccount"
          checked={student}
          onChange={(event) => setStudent(event.currentTarget.checked)}
        />
        <span className="auth-choice__text">Student account</span>
      </label>
      <p className="auth-offer" data-selected={student || undefined}>
        {studentOfferCopy(student)}
      </p>
    </>
  );

  const passwordStep = (
    <>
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
    </>
  );

  return (
    <form
      className="auth-form"
      method="post"
      noValidate
      aria-busy={mode === "busy"}
      onSubmit={step === "details" ? continueFromDetails : submit}
    >
      <StepMeter step={step} />
      {step === "details" ? detailsStep : passwordStep}
      <Feedback mode={mode} message={message} />
      {step === "details" ? (
        <SubmitButton busy={mode === "busy"}>Continue</SubmitButton>
      ) : (
        <div className="auth-step__actions">
          <Button variant="ghost" type="button" onClick={() => setStep("details")}>
            Back
          </Button>
          <SubmitButton busy={mode === "busy"}>Create member account</SubmitButton>
        </div>
      )}
    </form>
  );
}

export function ForgotPasswordForm({
  emailDeliveryConfigured,
}: {
  emailDeliveryConfigured: boolean;
}) {
  const { showToast } = useToast();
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
        showToast({ title: "Reset email could not be sent", description: "Try again later.", variant: "error" });
        return;
      }
      setMode("success");
      setMessage("If an account matches that address, a password reset email has been sent.");
      showToast({ title: "Reset request received", description: "If an account matches, a reset email will arrive shortly.", variant: "info" });
    } catch {
      setMode("error");
      setMessage("We could not send a reset email right now. Check your connection and try again.");
      showToast({ title: "Reset request unavailable", description: "Check your connection and try again.", variant: "error" });
    } finally {
      submitting.current = false;
    }
  }

  return (
    <form className="auth-form" method="post" noValidate aria-busy={mode === "busy"} onSubmit={submit}>
      {/* Kept as authored: this is a static configuration advisory, and `Feedback` would turn its
          non-live `note` role into an assertive alert announced on every page load. */}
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
  const { showToast } = useToast();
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
        showToast({ title: "Reset link could not be used", description: "Request a new password reset email.", variant: "error" });
        return;
      }
      setMode("success");
      setMessage("Your password has been updated. Sign in with your new password.");
      showToast({ title: "Password updated", description: "Sign in with your new password.", variant: "success" });
      router.refresh();
    } catch {
      setMode("error");
      setMessage("We could not update your password right now. Check your connection and try again.");
      showToast({ title: "Password could not be updated", description: "Check your connection and try again.", variant: "error" });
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

/**
 * Staff activation is the same password-reset exchange the gym already trusts,
 * presented as the one step the invitation promised. Setting the password here
 * is what verifies the address, so the flow needs no second email.
 */
export function ActivationForm({ token, invalidToken }: { token?: string; invalidToken: boolean }) {
  const { showToast } = useToast();
  const submitting = useRef(false);
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [attempted, setAttempted] = useState(false);
  const usable = Boolean(token) && !invalidToken;
  const [mode, setMode] = useState<FormMode>(usable ? "idle" : "error");
  const [message, setMessage] = useState(
    usable
      ? ""
      : "This activation link is not valid any more. Ask the owner of this gym to send the invitation again.",
  );

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current || !usable || !token) return;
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
        setMessage(
          "We could not activate the account with this link. Ask for a new invitation, or use “Forgot password?” on the sign-in page.",
        );
        showToast({
          title: "Activation link could not be used",
          description: "Ask the owner to send the invitation again.",
          variant: "error",
        });
        return;
      }
      setMode("success");
      setMessage(
        "Your account is active. Sign in with this email address and the password you just chose.",
      );
      showToast({
        title: "Account activated",
        description: "Sign in with this email address and your new password.",
        variant: "success",
      });
      /*
       * Setting the password does not create a session — the activation link only
       * proves that whoever opened it can read that mailbox. The invitee signs in
       * with the credential they just made, so /dashboard can send each role to
       * its own workspace on the strength of a real session.
       */
    } catch {
      setMode("error");
      setMessage("We could not activate your account right now. Check your connection and try again.");
      showToast({
        title: "Account could not be activated",
        description: "Check your connection and try again.",
        variant: "error",
      });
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
      {mode === "success" ? (
        <>
          <Feedback mode="success" message={message} />
          <p className="auth-hint">
            This link has now been used and cannot activate anything again. Nobody at the gym can see
            the password you chose.
          </p>
          <p className="auth-switch">
            <Link href="/login">Continue to sign in</Link>
          </p>
        </>
      ) : usable ? (
        <>
          <PasswordField
            id="activate-password"
            name="password"
            label="Choose your password"
            value={password}
            autoComplete="new-password"
            error={passwordError}
            describedBy="activate-password-guidance"
            onChange={setPassword}
          />
          <PasswordGuidance id="activate-password-guidance" password={password} />
          <PasswordField
            id="activate-confirm-password"
            name="confirmPassword"
            label="Confirm password"
            value={confirmation}
            autoComplete="new-password"
            error={confirmationError}
            onChange={setConfirmation}
          />
          <p className="auth-hint">
            Use this email address and your new password whenever you sign in. Nobody at the gym can see
            the password you choose here.
          </p>
          <Feedback mode={mode} message={message} />
          <SubmitButton busy={mode === "busy"}>Activate my account</SubmitButton>
        </>
      ) : (
        <>
          <Feedback mode={mode} message={message} />
          <p className="auth-switch">
            <Link href="/forgot-password">Send me a new link</Link>
          </p>
        </>
      )}
    </form>
  );
}

/**
 * Every refusal used to read "check your password", which sent people to change a
 * password that was working. A sign-in can be refused for reasons that have
 * nothing to do with the password — an authenticator already enrolled, a locked
 * account, a throttled device — and each one needs its own instruction.
 */
function enrolmentFailureCopy(code: AuthErrorCode | null): string {
  switch (code) {
    case "INVALID_PASSWORD":
      return "We could not verify that password. Re-enter it and try again.";
    case "NO_PASSWORD_CREDENTIAL":
      return "This account has no password to confirm because it signs in another way. Set a password first.";
    case "TOTP_ALREADY_ENABLED":
      return "An authenticator is already set up on this account. Turn two-step sign-in off to enrol a new one.";
    case "ACCOUNT_TEMPORARILY_LOCKED":
      return "Too many failed attempts. Wait for the lock to clear, then try again.";
    case "RATE_LIMITED":
      return "Too many attempts from this device. Try again in a minute.";
    default:
      return "We could not start authenticator setup. Try again, and tell the gym owner if it keeps happening.";
  }
}

function enrolmentCodeFailureCopy(code: AuthErrorCode | null): string {
  switch (code) {
    case "ACCOUNT_TEMPORARILY_LOCKED":
      return "Too many failed attempts. Wait for the lock to clear, then confirm the code again.";
    case "TWO_FACTOR_NOT_ENABLED":
    case "TOTP_NOT_ENABLED":
      return "That authenticator setup has ended. Start setup again to get a new code.";
    case "RATE_LIMITED":
      return "Too many attempts from this device. Try again in a minute.";
    default:
      return "That code was not accepted. Check your authenticator and try again.";
  }
}

export function MfaSetupForm({ appName }: { appName: string }) {
  const { showToast } = useToast();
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
      const copy = enrolmentFailureCopy(resolveAuthErrorCode(result.error));
      setMode("error");
      setMessage(copy);
      showToast({ title: "Authenticator setup could not start", description: copy, variant: "error" });
      return;
    }
    setSetup({ uri: result.data.totpURI, backupCodes: result.data.backupCodes });
    showToast({ title: "Authenticator setup started", description: "Scan the code and confirm with your authenticator.", variant: "info" });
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
      const copy = enrolmentCodeFailureCopy(resolveAuthErrorCode(result.error));
      setMode("error");
      setMessage(copy);
      showToast({ title: "Code not accepted", description: copy, variant: "error" });
      return;
    }
    setMode("success");
    setMessage("Multi-factor authentication is enabled. Save your backup codes before leaving.");
    showToast({ title: "Multi-factor authentication enabled", description: "Save your backup codes before leaving.", variant: "success" });
  }

  return setup ? (
    <div className="auth-form">
      <div className="auth-qr">
        <QRCodeSVG value={setup.uri} size={208} level="M" includeMargin />
      </div>
      <p className="auth-hint">Scan this code in an authenticator app, then enter the current six-digit code.</p>
      <form className="auth-form" method="post" onSubmit={confirmSetup}>
        <label className="auth-label" htmlFor="setup-totp-code">Authenticator code</label>
        <TextInput className="auth-input" id="setup-totp-code" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" required />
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
      <TextInput className="auth-input" id="mfa-password" name="password" type="password" autoComplete="current-password" required />
      <Feedback mode={mode} message={message} />
      <SubmitButton busy={mode === "busy"}>Set up authenticator</SubmitButton>
    </form>
  );
}
