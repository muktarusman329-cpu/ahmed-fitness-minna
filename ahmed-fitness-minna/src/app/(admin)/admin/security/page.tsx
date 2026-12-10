import { redirect } from "next/navigation";
import { AuthFrame } from "@/components/auth/AuthFrame";
import { AuthPanel } from "@/components/auth/AuthPanel";
import { MfaSetupForm } from "@/components/auth/AuthForms";
import { Feedback } from "@/components/ui/Feedback";
import { hasSatisfiedRoleMfa } from "@/lib/authorization";
import { isPrivilegedRole, requirePageActor } from "@/server/authz";
import { isMfaEnforcementEnabled } from "@/lib/auth-config";
import { getContent } from "@/server/content";

export default async function AdminSecurityPage() {
  const actor = await requirePageActor();
  if (!isPrivilegedRole(actor.role)) redirect("/dashboard");
  if (!isMfaEnforcementEnabled()) redirect("/admin");
  if (hasSatisfiedRoleMfa(actor, isMfaEnforcementEnabled())) redirect("/admin");
  const content = await getContent();

  return (
    <AuthFrame>
      <AuthPanel
        eyebrow="ACCOUNT SECURITY"
        title="Protect your staff account."
        description="Set up an authenticator before entering the administrative workspace."
      >
        {actor.twoFactorEnabled ? (
          <Feedback tone="error" icon={false} className="auth-feedback auth-feedback--error">
            This account currently signs in with emailed codes. Staff accounts must use an
            authenticator app, so set one up below to continue.
          </Feedback>
        ) : null}
        <MfaSetupForm appName={process.env.GYM_NAME?.trim() || content.brand.name} />
      </AuthPanel>
    </AuthFrame>
  );
}
