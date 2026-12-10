import Link from "next/link";
import { AuthPanel } from "@/components/auth/AuthPanel";
import { ActivationForm } from "@/components/auth/AuthForms";

/**
 * Staff activation is the invitation's single step: the token in the query
 * string is the library's own single-use, expiring reset token, and choosing a
 * password here is what verifies the address the Owner supplied.
 */
export default async function ActivateAccountPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string | string[]; error?: string }>;
}) {
  const params = await searchParams;
  const token = typeof params.token === "string" ? params.token : undefined;
  return (
    <AuthPanel
      eyebrow="ACCOUNT ACTIVATION"
      title="Choose your password."
      description="An account has been prepared for you at this gym. Pick a password to activate it — nobody else can see or choose it for you."
    >
      <ActivationForm token={token} invalidToken={params.error === "INVALID_TOKEN"} />
      <p className="auth-switch">
        <Link href="/login">Already activated? Sign in</Link>
      </p>
    </AuthPanel>
  );
}
