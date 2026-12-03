import { notFound } from "next/navigation";
import { MemberProfileForm } from "@/components/people/MemberProfileForm";
import { MemberWorkspaceShell } from "@/components/member/MemberWorkspaceShell";
import { getContent } from "@/server/content";
import { requirePageRole } from "@/server/authz";
import { getMemberProfileForActor } from "@/server/member-management";

export const dynamic = "force-dynamic";

export default async function MemberProfilePage() {
  const actor = await requirePageRole("Member");
  const [content, member] = await Promise.all([
    getContent(),
    getMemberProfileForActor(actor, actor.userId),
  ]);
  if (!member) notFound();

  return (
    <MemberWorkspaceShell
      brand={content.brand}
      actor={actor}
      memberNumber={member.memberNumber ?? "Pending"}
      title="My profile"
      description="Keep your personal and emergency contact information up to date."
    >
      <div className="member-detail-page">
        <section className="member-detail-intro">
          <div>
            <p className="member-kicker">YOUR INFORMATION</p>
            <h2>Profile details</h2>
            <p>Changes are saved to your own member profile.</p>
          </div>
        </section>
        <section className="member-profile-page-form" aria-label="Edit your profile">
          <MemberProfileForm
            member={member}
            endpoint="/api/member/profile"
            showPrivateFields
            heading="Personal information"
          />
        </section>
      </div>
    </MemberWorkspaceShell>
  );
}
