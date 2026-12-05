import type { ReactNode } from "react";
import { RoleWorkspaceShell } from "@/components/workspace/RoleWorkspaceShell";
import { TRAINER_NAV } from "@/components/workspace/trainer-nav";
import { getContent } from "@/server/content";
import { requirePageRole } from "@/server/authz";

export default async function TrainerLayout({ children }: { children: ReactNode }) {
  const actor = await requirePageRole("Trainer");
  const content = await getContent();

  return (
    <RoleWorkspaceShell
      brand={content.brand}
      actor={actor}
      identityMeta="Trainer access"
      nav={TRAINER_NAV}
      navLabel="Trainer"
      footerNote="COACH WITH CLARITY."
    >
      {children}
    </RoleWorkspaceShell>
  );
}
