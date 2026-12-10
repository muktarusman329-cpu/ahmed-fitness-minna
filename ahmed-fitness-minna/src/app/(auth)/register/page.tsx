import Link from "next/link";
import { AuthPanel } from "@/components/auth/AuthPanel";
import { RegisterForm } from "@/components/auth/AuthForms";
import { isGoogleAuthEnabled } from "@/lib/auth-config";
import { getOAuthErrorMessage } from "@/lib/auth-oauth";

type RegisterPageProps = {
  searchParams: Promise<{ next?: string | string[]; error?: string | string[] }>;
};

function safeNextPath(value: string | string[] | undefined): string {
  const raw = Array.isArray(value) ? value[0] : value;
  if (!raw || !raw.startsWith("/") || raw.startsWith("//") || raw.includes("\\")) {
    return "/dashboard";
  }
  return raw;
}

export default async function RegisterPage({ searchParams }: RegisterPageProps) {
  const params = await searchParams;
  const redirectTo = safeNextPath(params.next);

  return (
    <AuthPanel
      eyebrow="CREATE ACCOUNT"
      title="Start your journey."
      description="Create a secure member account to begin your transformation."
    >
      <RegisterForm
        redirectTo={redirectTo}
        googleEnabled={isGoogleAuthEnabled()}
        oauthError={getOAuthErrorMessage(params.error)}
      />
      <p className="auth-switch">Already registered? <Link href="/login">Sign in</Link>.</p>
    </AuthPanel>
  );
}
