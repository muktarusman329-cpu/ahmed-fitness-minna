import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRightIcon, LockIcon } from "@/components/ui/Icons";
import { MemberPageHeading } from "@/components/workspace/PageHeading";
import { SecondFactorPanel } from "@/components/auth/SecondFactorPanel";
import { requirePageRole } from "@/server/authz";
import { getMemberProfileForActor } from "@/server/member-management";
import { resolveSecondFactorMethod } from "@/server/two-factor-policy";
import { isAuthEmailConfigured } from "@/lib/auth-email";

export const dynamic = "force-dynamic";

export default async function MemberSecurityPage() {
  const actor = await requirePageRole("Member");
  const member = await getMemberProfileForActor(actor, actor.userId);
  if (!member) notFound();
  const emailDeliveryConfigured = isAuthEmailConfigured();
  const secondFactorMethod = await resolveSecondFactorMethod(actor.userId, actor.twoFactorEnabled);

  return (
    <>
      <MemberPageHeading
        title="Account security"
        description="Manage your sign-in details and understand the security features protecting your account."
      />
      <div className="member-detail-page member-security-page">
        <section className="member-detail-intro">
          <div>
            <p className="member-kicker">SIGN-IN & PROTECTION</p>
            <h2>Keep your account secure</h2>
            <p>Your account uses the platform’s existing secure authentication and session controls.</p>
          </div>
        </section>

        <section className="member-security-card" aria-labelledby="member-password-title">
          <div className="member-security-card__icon" aria-hidden="true">
            <LockIcon size="nav" />
          </div>
          <div className="member-security-card__content">
            <p className="member-kicker">PASSWORD</p>
            <h2 id="member-password-title">Password recovery</h2>
            <p>
              Use the supported password recovery flow to request a password reset for your account.
              The reset link is sent to your account email address.
            </p>
            {!emailDeliveryConfigured ? (
              <p className="member-security-card__notice" role="status">
                Email delivery is not configured, so password-reset emails cannot currently be delivered.
                Recovery will remain unavailable until an email provider is configured.
              </p>
            ) : null}
            <Link className="member-security-card__link" href="/forgot-password">
              Open password recovery <span aria-hidden="true"><ArrowRightIcon size="micro" /></span>
            </Link>
          </div>
        </section>

        <SecondFactorPanel
          method={secondFactorMethod ?? "none"}
          emailDeliveryConfigured={emailDeliveryConfigured}
        />

        <section className="member-security-note">
          <p className="member-kicker">AUTHENTICATION</p>
          <p>
            Privileged staff accounts continue to use their existing security requirements. Do not
            share your password or the codes it unlocks.
          </p>
        </section>
      </div>
    </>
  );
}


