import { redirect } from "next/navigation";
import { AuthFrame } from "@/components/auth/AuthFrame";
import { AuthPanel } from "@/components/auth/AuthPanel";
import { MfaSetupForm } from "@/components/auth/AuthForms";
import { isPrivilegedRole, requirePageActor } from "@/server/authz";
import { isMfaEnforcementEnabled } from "@/lib/auth-config";
import { getContent } from "@/server/content";

export default async function AdminSecurityPage() {
  const actor = await requirePageActor();
  if (!isPrivilegedRole(actor.role)) redirect("/dashboard");
  if (!isMfaEnforcementEnabled()) redirect("/admin");
  if (actor.twoFactorEnabled) redirect("/admin");
  const content = await getContent();

  return (
    <AuthFrame>
      <AuthPanel
        eyebrow="ACCOUNT SECURITY"
        title="Protect your staff account."
        description="Set up an authenticator before entering the administrative workspace."
      >
        <MfaSetupForm appName={process.env.GYM_NAME?.trim() || content.brand.name} />
      </AuthPanel>
    </AuthFrame>
  );
}
