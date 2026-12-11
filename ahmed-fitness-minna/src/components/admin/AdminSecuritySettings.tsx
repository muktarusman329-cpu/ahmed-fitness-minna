"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { authClient } from "@/lib/auth-client";
import { useToast } from "@/components/ui/ToastProvider";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Feedback } from "@/components/ui/Feedback";
import { Field } from "@/components/ui/Field";
import { TextInput } from "@/components/ui/TextInput";
import { MfaSetupForm } from "@/components/auth/AuthForms";
import { resolveAuthErrorCode } from "@/lib/auth-error";
import {
  getPasswordRequirements,
  getPasswordStrength,
  getPasswordValidationError,
  PASSWORD_MAXIMUM_LENGTH,
} from "@/lib/password-policy";

export type SecondFactorMethod = "none" | "otp" | "totp";

export type AdminSecuritySettingsProps = {
  role: string;
  email: string;
  emailVerified: boolean;
  permissions: string[];
  secondFactorMethod: SecondFactorMethod;
  appName: string;
};

const STATUS: Record<
  SecondFactorMethod,
  { tone: "success" | "warning" | "danger"; label: string }
> = {
  totp: { tone: "success", label: "Authenticator app" },
  otp: { tone: "warning", label: "Emailed codes" },
  none: { tone: "danger", label: "Not set up" },
};

const SUMMARY: Record<SecondFactorMethod, string> = {
  totp: "Sign-ins ask for a six-digit code from your authenticator app, then your password.",
  otp: "Sign-ins ask for a six-digit code sent to your verified email address.",
  none: "Only your password protects this account right now.",
};

type PasswordTone = "idle" | "success" | "error";

function PasswordField({
  id,
  label,
  value,
  autoComplete,
  error,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  autoComplete: string;
  error?: string;
  onChange: (value: string) => void;
}) {
  const [visible, setVisible] = useState(false);
  /* The toggle sits absolutely positioned inside `.auth-password-control`, the same
     documented exception `PasswordField` in the auth forms uses, so the two screens
     cannot drift into different password-field behaviour. `Field` owns the error id. */
  return (
    <Field id={id} label={label} error={error} required>
      <div className="auth-password-control">
        <TextInput
          className="auth-input"
          id={id}
          name={id}
          type={visible ? "text" : "password"}
          autoComplete={autoComplete}
          maxLength={PASSWORD_MAXIMUM_LENGTH + 1}
          required
          error={error}
          value={value}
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
    </Field>
  );
}

export function AdminSecuritySettings({
  role,
  email,
  emailVerified,
  permissions,
  secondFactorMethod,
  appName,
}: AdminSecuritySettingsProps) {
  const router = useRouter();
  const { showToast } = useToast();

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [revokeOtherSessions, setRevokeOtherSessions] = useState(true);
  const [passwordErrors, setPasswordErrors] = useState<{
    current?: string;
    next?: string;
    confirm?: string;
  }>({});
  const [passwordMessage, setPasswordMessage] = useState("");
  const [passwordTone, setPasswordTone] = useState<PasswordTone>("idle");
  const [passwordBusy, setPasswordBusy] = useState(false);

  const [disableOpen, setDisableOpen] = useState(false);
  const [disablePassword, setDisablePassword] = useState("");
  const [disableMessage, setDisableMessage] = useState("");
  const [disableBusy, setDisableBusy] = useState(false);

  const strength = getPasswordStrength(newPassword);

  function clearPasswordError(field: keyof typeof passwordErrors) {
    setPasswordErrors((current) =>
      current[field] === undefined ? current : { ...current, [field]: undefined },
    );
    setPasswordTone("idle");
    setPasswordMessage("");
  }

  async function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (passwordBusy) return;

    const errors: typeof passwordErrors = {};
    if (!currentPassword) errors.current = "Enter your current password.";
    if (!newPassword) {
      errors.next = "Enter a new password.";
    } else {
      const policyError = getPasswordValidationError(newPassword);
      if (policyError) errors.next = policyError;
      else if (newPassword === currentPassword) {
        errors.next = "Your new password must be different from your current one.";
      }
    }
    if (!confirmPassword) errors.confirm = "Re-enter your new password.";
    else if (confirmPassword !== newPassword) errors.confirm = "Both new passwords must match.";

    if (Object.keys(errors).length > 0) {
      setPasswordErrors(errors);
      setPasswordTone("error");
      setPasswordMessage("Fix the highlighted fields and try again.");
      return;
    }

    setPasswordBusy(true);
    setPasswordTone("idle");
    setPasswordMessage("");
    try {
      const result = await authClient.changePassword({
        currentPassword,
        newPassword,
        revokeOtherSessions,
      });
      if (result.error) {
        setPasswordTone("error");
        setPasswordMessage(
          "We could not change your password. Check your current password and try again.",
        );
        showToast({
          title: "Password not changed",
          description: "Check your current password and try again.",
          variant: "error",
        });
        return;
      }
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPasswordErrors({});
      setPasswordTone("success");
      setPasswordMessage(
        revokeOtherSessions
          ? "Password changed and every other device signed out. A confirmation was emailed to you."
          : "Password changed. A confirmation was emailed to you.",
      );
      showToast({
        title: "Password changed",
        description: "Your new password works from your next sign-in.",
        variant: "success",
      });
      router.refresh();
    } catch {
      setPasswordTone("error");
      setPasswordMessage(
        "We could not reach the gym right now. Check your connection and try again.",
      );
    } finally {
      setPasswordBusy(false);
    }
  }

  function closeDisableDialog() {
    setDisableOpen(false);
    setDisablePassword("");
    setDisableMessage("");
  }

  async function disableSecondFactor(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disableBusy) return;
    if (!disablePassword) {
      setDisableMessage("Enter your password to confirm this change.");
      return;
    }

    setDisableBusy(true);
    setDisableMessage("");
    try {
      const result = await authClient.twoFactor.disable({ password: disablePassword });
      if (result.error) {
        const code = resolveAuthErrorCode(result.error);
        const copy =
          code === "INVALID_PASSWORD"
            ? "We could not verify that password. Re-enter it and try again."
            : code === "NO_PASSWORD_CREDENTIAL"
              ? "This account has no password to confirm, so two-step sign-in stays as it is."
              : code === "ACCOUNT_TEMPORARILY_LOCKED"
                ? "Too many failed attempts. Wait for the lock to clear, then try again."
                : code === "RATE_LIMITED"
                  ? "Too many attempts from this device. Try again in a minute."
                  : "We could not turn off two-step sign-in. Try again, and tell the gym owner if it keeps happening.";
        setDisableMessage(copy);
        showToast({
          title: "Two-step sign-in stayed on",
          description: copy,
          variant: "error",
        });
        return;
      }
      closeDisableDialog();
      showToast({
        title: "Two-step sign-in turned off",
        description: "Set an authenticator app up again to restore staff access.",
        variant: "warning",
      });
      router.refresh();
    } catch {
      setDisableMessage("We could not reach the gym right now. Check your connection and try again.");
    } finally {
      setDisableBusy(false);
    }
  }

  return (
    <div className="admin-security">
      <article className="admin-card admin-security__card" aria-labelledby="admin-security-2fa">
        <div className="admin-card__heading">
          <div>
            <p className="admin-card__kicker">TWO-STEP SIGN-IN</p>
            <h2 id="admin-security-2fa">Second factor</h2>
          </div>
          <Badge tone={STATUS[secondFactorMethod].tone}>{STATUS[secondFactorMethod].label}</Badge>
        </div>
        <p className="admin-security__status" role="status">
          {SUMMARY[secondFactorMethod]}
        </p>
        <p className="admin-security__note">
          Owner and administrator accounts keep an authenticator app as their second factor. Emailed
          sign-in codes are offered to members only, so this account cannot switch to them.
        </p>

        {secondFactorMethod === "none" ? (
          <div className="admin-security__setup">
            <MfaSetupForm appName={appName} />
          </div>
        ) : (
          <div className="admin-security__actions">
            <Button variant="secondary" size="compact" onClick={() => setDisableOpen(true)}>
              Turn off two-step sign-in
            </Button>
          </div>
        )}
      </article>

      <article className="admin-card admin-security__card" aria-labelledby="admin-security-password">
        <div className="admin-card__heading">
          <div>
            <p className="admin-card__kicker">PASSWORD</p>
            <h2 id="admin-security-password">Change your password</h2>
          </div>
        </div>
        <p className="admin-security__status">
          The existing account policy applies. A confirmation email goes to your address whenever the
          password changes.
        </p>

        <form className="admin-security__form" method="post" noValidate onSubmit={changePassword}>
          <PasswordField
            id="security-current-password"
            label="Current password"
            value={currentPassword}
            autoComplete="current-password"
            error={passwordErrors.current}
            onChange={(value) => {
              setCurrentPassword(value);
              clearPasswordError("current");
            }}
          />
          <PasswordField
            id="security-new-password"
            label="New password"
            value={newPassword}
            autoComplete="new-password"
            error={passwordErrors.next}
            onChange={(value) => {
              setNewPassword(value);
              clearPasswordError("next");
            }}
          />
          <div className="auth-password-guidance" id="security-new-password-guidance">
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
              {getPasswordRequirements(newPassword).map(({ id, label, isMet }) => (
                <li
                  className={isMet ? "is-met" : ""}
                  aria-label={`${label}: ${isMet ? "met" : "not met"}`}
                  key={id}
                >
                  <span aria-hidden="true">{isMet ? "✓" : "○"}</span>
                  {label}
                </li>
              ))}
            </ul>
          </div>
          <PasswordField
            id="security-confirm-password"
            label="Confirm new password"
            value={confirmPassword}
            autoComplete="new-password"
            error={passwordErrors.confirm}
            onChange={(value) => {
              setConfirmPassword(value);
              clearPasswordError("confirm");
            }}
          />

          <label className="admin-security__checkbox">
            <input
              type="checkbox"
              checked={revokeOtherSessions}
              onChange={(event) => setRevokeOtherSessions(event.currentTarget.checked)}
            />
            <span>Sign out of all other devices</span>
          </label>

          {passwordMessage ? (
            <Feedback tone={passwordTone === "idle" ? "info" : passwordTone}>
              {passwordMessage}
            </Feedback>
          ) : null}
          <div className="admin-security__actions">
            <Button type="submit" variant="primary" loading={passwordBusy}>
              Change password
            </Button>
            <Link className="admin-security__link" href="/forgot-password">
              Forgot your password?
            </Link>
          </div>
        </form>
      </article>

      <article className="admin-card admin-security__card" aria-labelledby="admin-security-account">
        <div className="admin-card__heading">
          <div>
            <p className="admin-card__kicker">ACCOUNT</p>
            <h2 id="admin-security-account">Access and status</h2>
          </div>
        </div>
        <dl className="admin-security__facts">
          <div>
            <dt>Role</dt>
            <dd>{role}</dd>
          </div>
          <div>
            <dt>Sign-in email</dt>
            <dd>{email}</dd>
          </div>
          <div>
            <dt>Email verification</dt>
            <dd>{emailVerified ? "Verified" : "Not verified"}</dd>
          </div>
          <div>
            <dt>Permissions</dt>
            <dd>{permissions.length > 0 ? permissions.join(", ") : "None beyond your role"}</dd>
          </div>
        </dl>
        <p className="admin-security__note">
          Permissions are granted by an owner from the staff workspace. If something here looks wrong,
          ask an owner rather than changing it yourself.
        </p>
      </article>

      <Dialog
        open={disableOpen}
        className="dialog"
        onOpenChange={(open) => (open ? setDisableOpen(true) : closeDisableDialog())}
        title="Turn off two-step sign-in?"
        description="This removes the second factor from your account. Staff access stays blocked until an authenticator app is set up again, so you will be returned to the setup screen."
      >
        <form className="admin-security__dialog-form" method="post" onSubmit={disableSecondFactor}>
          <Field id="security-disable-password" label="Confirm your password" required>
            <TextInput
              className="auth-input"
              id="security-disable-password"
              name="password"
              type="password"
              autoComplete="current-password"
              required
              value={disablePassword}
              onChange={(event) => setDisablePassword(event.currentTarget.value)}
            />
          </Field>
          {disableMessage ? <Feedback tone="error">{disableMessage}</Feedback> : null}
          <div className="admin-security__dialog-actions">
            <Button type="submit" variant="danger" loading={disableBusy}>
              Turn it off
            </Button>
            <Button type="button" variant="ghost" onClick={closeDisableDialog}>
              Keep it on
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}