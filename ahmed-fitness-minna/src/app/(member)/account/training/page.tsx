import { notFound } from "next/navigation";
import { MemberPageHeading } from "@/components/workspace/PageHeading";
import { MemberTrainingPanel } from "@/components/training/MemberTrainingPanel";
import { requirePageRole } from "@/server/authz";
import { getContent } from "@/server/content";
import { getMemberProfileForActor } from "@/server/member-management";

export const dynamic = "force-dynamic";

export default async function MemberTrainingPage() {
  const actor = await requirePageRole("Member");
  const [member, content] = await Promise.all([
    getMemberProfileForActor(actor, actor.userId),
    getContent(),
  ]);
  if (!member) notFound();

  const configuredHero =
    content.hero.poster ?? content.hero.slides[0] ?? content.gallery[0]?.image;
  const heroImage = {
    src: configuredHero?.src ?? "/content/gallery/1052927587906402493.jpg",
    alt: configuredHero?.alt ?? "Members training at LAMAR FITNESS",
  };

  return (
    <>
      <MemberPageHeading
        title="My training"
        description="Your workout plans, scheduled sessions and measurable progress in one place."
      />
      <MemberTrainingPanel heroImage={heroImage} />
    </>
  );
}
