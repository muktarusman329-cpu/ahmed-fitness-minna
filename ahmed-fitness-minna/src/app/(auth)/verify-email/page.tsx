import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthPanel } from "@/components/auth/AuthPanel";
import { VerifyEmailFlow } from "@/components/auth/VerifyEmailFlow";
import { isAuthEmailConfigured } from "@/lib/auth-email";
import { isEmailVerificationEnabled } from "@/lib/auth-config";

export const dynamic = "force-dynamic";

type VerifyEmailPageProps = {
  searchParams: Promise<{ token?: string | string[] }>;
};

/**
 * Only the first value is used: a repeated parameter means the link was
 * assembled badly, and claiming an ambiguous token would make the single-use
 * record disagree with the token Better Auth actually verifies.
 */
function firstValue(value: string | string[] | undefined): string | null {
  const raw = Array.isArray(value) ? value[0] : value;
  return raw && raw.length > 0 && raw.length <= 4096 ? raw : null;
}

export default async function VerifyEmailPage({ searchParams }: VerifyEmailPageProps) {
  const params = await searchParams;
  const token = firstValue(params.token);
  const verificationRequired = isEmailVerificationEnabled();
  // Without a token to consume there is nothing to verify, and a signed-out
  // visitor has no account to resend to. Protected routes redirect here only
  // for someone whose session still needs a confirmed address.
  if (!token && !verificationRequired) redirect("/login");

  return (
    <AuthPanel
      eyebrow="EMAIL VERIFICATION"
      title="Verify your email."
      description="Confirm your address so the gym knows the account is really yours."
    >
      <VerifyEmailFlow
        token={token}
        emailDeliveryConfigured={isAuthEmailConfigured()}
      />
      <p className="auth-switch"><Link href="/login">Back to sign in</Link></p>
    </AuthPanel>
  );
}
