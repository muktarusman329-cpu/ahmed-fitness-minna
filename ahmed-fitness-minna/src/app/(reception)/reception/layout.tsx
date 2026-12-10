import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { ReceptionWorkspaceShell } from "@/components/workspace/ReceptionWorkspaceShell";
import { getContent } from "@/server/content";
import { requirePagePermission } from "@/server/authz";

export default async function ReceptionLayout({ children }: { children: ReactNode }) {
  const actor = await requirePagePermission("attendance:verify");
  if (!["Owner", "Administrator", "Reception"].includes(actor.role)) {
    redirect("/dashboard");
  }
  const content = await getContent();
  const dateLabel = new Intl.DateTimeFormat("en-NG", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Africa/Lagos",
  }).format(new Date());

  return (
    <ReceptionWorkspaceShell brand={content.brand} actor={actor} dateLabel={dateLabel}>
      {children}
    </ReceptionWorkspaceShell>
  );
}
