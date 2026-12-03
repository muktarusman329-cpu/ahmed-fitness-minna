import Link from "next/link";
import { AuthPanel } from "@/components/auth/AuthPanel";
import { LoginForm } from "@/components/auth/AuthForms";
import { isEmailVerificationEnabled } from "@/lib/auth-config";

export default function LoginPage() {
  return (
    <AuthPanel
      eyebrow="MEMBER ACCESS"
      title="Welcome back."
      description="Sign in to continue your fitness journey."
    >
      <LoginForm />
      <p className="auth-switch">New here? <Link href="/register">Create a member account</Link>.</p>
      {isEmailVerificationEnabled() ? (
        <p className="auth-switch">Need to verify your email? <Link href="/verify-email">Resend a verification link</Link>.</p>
      ) : null}
    </AuthPanel>
  );
}
