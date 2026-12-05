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
            allowPhotoUpload={false}
            heading="Personal information"
          />
        </section>
      </div>
    </>
  );
}
