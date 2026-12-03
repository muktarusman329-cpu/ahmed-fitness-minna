import { notFound } from "next/navigation";
import { GymSettingsForm } from "@/components/admin/GymSettingsForm";
import { WebsiteSettingsHeader } from "@/components/admin/WebsiteSettingsWorkspace";
import { WebsiteSettingsNav } from "@/components/admin/WebsiteSettingsNav";
import { DashboardShell } from "@/components/auth/DashboardShell";
import { getWebsiteSettingsPage } from "@/config/website-settings-pages";
import { hasPermission } from "@/lib/authorization";
import { requirePagePermission } from "@/server/authz";
import { getContent } from "@/server/content";
import { getGymSettings } from "@/server/gym-settings";

export default async function WebsiteSettingsCategoryPage({
  params,
}: {
  params: Promise<{ section: string }>;
}) {
  const { section: sectionId } = await params;
  const section = getWebsiteSettingsPage(sectionId);
  if (!section || section.id === "overview") notFound();

  const actor = await requirePagePermission("settings:read");
  const canEdit = hasPermission(actor, "settings:write");
  const [content, snapshot] = await Promise.all([getContent(), getGymSettings()]);

  return (
    <DashboardShell
      brand={content.brand}
      actor={actor}
      title="Website settings"
      description="Manage the published identity and content for your public website."
      hidePageHeading
    >
      <div className="cms-settings">
        <WebsiteSettingsHeader
          eyebrow="Website configuration"
          title={section.label}
          description={section.description}
          revision={snapshot.revision}
          updatedAt={snapshot.updatedAt}
        />
        <div className="cms-settings__layout">
          <WebsiteSettingsNav active={section.id} />
          <main className="cms-settings__main">
            <GymSettingsForm
              section={section.id}
              initialSettings={snapshot.settings}
              initialRevision={snapshot.revision}
              siteUrl={content.siteUrl}
              canEdit={canEdit}
            />
          </main>
        </div>
      </div>
    </DashboardShell>
  );
}
