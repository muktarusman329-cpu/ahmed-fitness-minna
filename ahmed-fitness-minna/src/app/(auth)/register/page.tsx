import Link from "next/link";
import { AuthPanel } from "@/components/auth/AuthPanel";
import { RegisterForm } from "@/components/auth/AuthForms";
import { isGoogleAuthEnabled } from "@/lib/auth-config";
import { getOAuthErrorMessage } from "@/lib/auth-oauth";
import { MEMBERSHIP_PATH, withPlanParam } from "@/lib/plans";

type RegisterPageProps = {
  searchParams: Promise<{ next?: string | string[]; error?: string | string[]; plan?: string | string[] }>;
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
  const next = safeNextPath(params.next);
  const requestedPlan = Array.isArray(params.plan) ? params.plan[0] : params.plan;
  // A visitor who arrived from a plan card keeps that plan through sign-up. The id is only
  // re-attached to the member workspace, which is the screen that understands it, and the
  // workspace checks it against the published plans again before it means anything there.
  const redirectTo =
    next === MEMBERSHIP_PATH ? withPlanParam(next, requestedPlan) : next;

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
