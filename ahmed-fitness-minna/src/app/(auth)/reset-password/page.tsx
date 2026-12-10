import Link from "next/link";
import { AuthPanel } from "@/components/auth/AuthPanel";
import { ResetPasswordForm } from "@/components/auth/AuthForms";

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string | string[]; error?: string }>;
}) {
  const params = await searchParams;
  const token = typeof params.token === "string" ? params.token : undefined;
  return (
    <AuthPanel
      eyebrow="PASSWORD RESET"
      title="Choose a new password."
      description="Use a strong password that you have not used here before."
    >
      <ResetPasswordForm token={token} invalidToken={params.error === "INVALID_TOKEN"} />
      <p className="auth-switch"><Link href="/forgot-password">Request another reset link</Link></p>
    </AuthPanel>
  );
}
