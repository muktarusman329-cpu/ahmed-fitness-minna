import Link from "next/link";
import { AuthPanel } from "@/components/auth/AuthPanel";
import { VerificationForm } from "@/components/auth/AuthForms";

export default function VerifyEmailPage() {
  return (
    <AuthPanel
      eyebrow="EMAIL VERIFICATION"
      title="Verify your email."
      description="Check your inbox for a verification link. You can request another below."
    >
      <VerificationForm />
      <p className="auth-switch"><Link href="/login">Back to sign in</Link></p>
    </AuthPanel>
  );
}
