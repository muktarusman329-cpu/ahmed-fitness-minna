import { redirect } from "next/navigation";
import { ProfilePictureCard } from "@/components/people/ProfilePictureCard";
import { RolePageHeading } from "@/components/workspace/PageHeading";
import { requirePagePermission } from "@/server/authz";
import { getStorageLimits } from "@/server/storage/config";

export const dynamic = "force-dynamic";

export default async function ReceptionProfilePage() {
  const actor = await requirePagePermission("attendance:verify");
  if (!["Owner", "Administrator", "Reception"].includes(actor.role)) {
    redirect("/dashboard");
  }

  return (
    <>
      <RolePageHeading
        kicker="ENTRANCE WORKSPACE"
        className="reception-shell__heading"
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
