import { notFound } from "next/navigation";
import { MemberProfileForm } from "@/components/people/MemberProfileForm";
import { ProfilePictureCard } from "@/components/people/ProfilePictureCard";
import { MemberPageHeading } from "@/components/workspace/PageHeading";
import { requirePageRole } from "@/server/authz";
import { getMemberProfileForActor } from "@/server/member-management";
import { getStorageLimits } from "@/server/storage/config";

export const dynamic = "force-dynamic";

export default async function MemberProfilePage() {
  const actor = await requirePageRole("Member");
  const member = await getMemberProfileForActor(actor, actor.userId);
  if (!member) notFound();

  return (
    <>
      <MemberPageHeading
        title="My profile"
        description="Keep your personal and emergency contact information up to date."
      />
      <div className="member-detail-page">
        <ProfilePictureCard
          name={actor.name}
          email={actor.email}
          role={actor.role}
          initialImage={actor.image}
          maxBytes={getStorageLimits().maxImageBytes}
        />
        <details className="member-detail-disclosure">
          <summary>
            <span>
              <span className="member-kicker">YOUR INFORMATION</span>
              <strong>Profile details</strong>
              <small>Contact and emergency details. Changes are saved to your own member profile.</small>
            </span>
          </summary>
          <div className="member-profile-page-form">
            <MemberProfileForm
              member={member}
              endpoint="/api/member/profile"
              showPrivateFields
              allowPhotoUpload={false}
              heading={null}
            />
          </div>
        </details>
      </div>
    </>
  );
}
