import { redirect } from "next/navigation";
import { AdminSecuritySettings } from "@/components/admin/AdminSecuritySettings";
import { AuthFrame } from "@/components/auth/AuthFrame";
import { AuthPanel } from "@/components/auth/AuthPanel";
import { MfaSetupForm } from "@/components/auth/AuthForms";
import { Feedback } from "@/components/ui/Feedback";
import { AdminPageHeading } from "@/components/workspace/PageHeading";
import { hasSatisfiedRoleMfa } from "@/lib/authorization";
import { isMfaEnforcementEnabled } from "@/lib/auth-config";
import { isPrivilegedRole, requirePageActor } from "@/server/authz";
import { getContent } from "@/server/content";
import { resolveSecondFactorMethod } from "@/server/two-factor-policy";

export const dynamic = "force-dynamic";

/**
 * One route, two states. An account that has not satisfied the staff second factor
 * still meets the full-bleed enrolment gate every other admin page redirects to; an
 * account that has gets the settings page the admin navigation has always pointed at.
 * Both states are decided server-side from the same predicate, so neither can bounce
 * the other into a loop.
 */
export default async function AdminSecurityPage() {
  const actor = await requirePageActor();
  if (!isPrivilegedRole(actor.role)) redirect("/dashboard");

  const enforcementEnabled = isMfaEnforcementEnabled();
  const content = await getContent();
  const appName = process.env.GYM_NAME?.trim() || content.brand.name;

  if (!hasSatisfiedRoleMfa(actor, enforcementEnabled)) {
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
          <MfaSetupForm appName={appName} />
        </AuthPanel>
      </AuthFrame>
    );
  }

  // Resolved here rather than read off the session so the card stays accurate even
  // where enforcement is switched off and the actor carries no method at all.
  const secondFactorMethod = await resolveSecondFactorMethod(actor.userId, actor.twoFactorEnabled);

  return (
    <>
      <AdminPageHeading
        role={actor.role}
        title="Security settings"
        description="Review your second factor, change your password, and check what this account can reach."
      />
      <AdminSecuritySettings
        role={actor.role}
        email={actor.email}
        emailVerified={actor.emailVerified === true}
        permissions={actor.permissions}
        secondFactorMethod={secondFactorMethod ?? "none"}
        appName={appName}
      />
    </>
  );
}