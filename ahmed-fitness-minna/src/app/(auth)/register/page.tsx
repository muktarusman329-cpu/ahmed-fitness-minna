import Link from "next/link";
import { AuthPanel } from "@/components/auth/AuthPanel";
import { RegisterForm } from "@/components/auth/AuthForms";

export default function RegisterPage() {
  return (
    <AuthPanel
      eyebrow="CREATE ACCOUNT"
      title="Start your journey."
      description="Create a secure member account to begin your transformation."
    >
      <RegisterForm />
      <p className="auth-switch">Already registered? <Link href="/login">Sign in</Link>.</p>
    </AuthPanel>
  );
}
