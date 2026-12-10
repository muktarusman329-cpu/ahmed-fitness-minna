import Link from "next/link";
import { AuthPanel } from "@/components/auth/AuthPanel";
import { ForgotPasswordForm } from "@/components/auth/AuthForms";
import { isAuthEmailConfigured } from "@/lib/auth-email";

export default function ForgotPasswordPage() {
  return (
    <AuthPanel
      eyebrow="PASSWORD RESET"
      title="Reset your password."
      description="Enter the email address linked to your account."
    >
      <ForgotPasswordForm emailDeliveryConfigured={isAuthEmailConfigured()} />
      <p className="auth-switch"><Link href="/login">Back to sign in</Link></p>
    </AuthPanel>
  );
}
