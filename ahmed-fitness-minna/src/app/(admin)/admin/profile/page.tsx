import { ProfilePictureCard } from "@/components/people/ProfilePictureCard";
import { AdminPageHeading } from "@/components/workspace/PageHeading";
import { requirePageRole } from "@/server/authz";
import { getStorageLimits } from "@/server/storage/config";

export const dynamic = "force-dynamic";

export default async function AdminProfilePage() {
  const actor = await requirePageRole(["Owner", "Administrator"]);

  return (
    <>
      <AdminPageHeading
        role={actor.role}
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
