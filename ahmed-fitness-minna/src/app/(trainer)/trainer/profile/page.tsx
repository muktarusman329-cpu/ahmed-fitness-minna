import { ProfilePictureCard } from "@/components/people/ProfilePictureCard";
import { RolePageHeading } from "@/components/workspace/PageHeading";
import { requirePageRole } from "@/server/authz";
import { getStorageLimits } from "@/server/storage/config";

export const dynamic = "force-dynamic";

export default async function TrainerProfilePage() {
  const actor = await requirePageRole("Trainer");

  return (
    <>
      <RolePageHeading
        kicker="TRAINER WORKSPACE"
        title="My profile"
        description="Manage your own profile picture. Only you can change it."
      />
      <ProfilePictureCard
        name={actor.name}
        email={actor.email}
        role={actor.role}
        initialImage={actor.image}
        maxBytes={getStorageLimits().maxImageBytes}
      />
    </>
  );
}
