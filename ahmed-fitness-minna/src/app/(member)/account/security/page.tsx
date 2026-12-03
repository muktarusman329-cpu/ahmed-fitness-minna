import Link from "next/link";
import { notFound } from "next/navigation";
import { MemberWorkspaceShell } from "@/components/member/MemberWorkspaceShell";
import { getContent } from "@/server/content";
import { requirePageRole } from "@/server/authz";
import { getMemberProfileForActor } from "@/server/member-management";
import { isAuthEmailConfigured } from "@/lib/auth-email";

export const dynamic = "force-dynamic";

export default async function MemberSecurityPage() {
  const actor = await requirePageRole("Member");
  const [content, member] = await Promise.all([
    getContent(),
    getMemberProfileForActor(actor, actor.userId),
  ]);
  if (!member) notFound();
  const emailDeliveryConfigured = isAuthEmailConfigured();

  return (
    <MemberWorkspaceShell
      brand={content.brand}
      actor={actor}
      memberNumber={member.memberNumber ?? "Pending"}
      title="Account security"
      description="Manage your sign-in details and understand the security features protecting your account."
    >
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
            <SecurityIcon />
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
              Open password recovery <span aria-hidden="true">→</span>
            </Link>
          </div>
        </section>

        <section className="member-security-note">
          <p className="member-kicker">AUTHENTICATION</p>
          <p>
            No additional member security controls are available in this workspace. Do not share your
            password; privileged staff accounts continue to use their existing security requirements.
          </p>
        </section>
      </div>
    </MemberWorkspaceShell>
  );
}

function SecurityIcon() {
  return (
    <svg
      aria-hidden="true"
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect x="4" y="11" width="16" height="10" rx="2" />
      <path d="M8 11V7a4 4 0 0 1 8 0v4M12 15v2" />
    </svg>
  );
}
