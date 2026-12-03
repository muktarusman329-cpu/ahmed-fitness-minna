import { notFound } from "next/navigation";
import { GymSettingsForm } from "@/components/admin/GymSettingsForm";
import { WebsiteSettingsNavigation } from "@/components/admin/WebsiteSettingsWorkspace";
import { DashboardShell } from "@/components/auth/DashboardShell";
import { getWebsiteSettingsPage } from "@/config/website-settings-pages";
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

  const actor = await requirePagePermission("settings:write");
  const [content, snapshot] = await Promise.all([getContent(), getGymSettings()]);

  return (
    <DashboardShell
      brand={content.brand}
      actor={actor}
      title="Website settings"
      description="Manage the published identity and content for your public website."
    >
      <div className="website-settings">
        <WebsiteSettingsNavigation active={section.id} />
        <div className="website-settings-main">
          <div className="website-settings-section-heading">
            <div>
              <span className="website-settings-kicker">WEBSITE CONFIGURATION</span>
              <h2>{section.label}</h2>
            </div>
            <p>{section.description}</p>
          </div>
          <GymSettingsForm
            section={section.id}
            initialSettings={snapshot.settings}
            initialRevision={snapshot.revision}
          />
        </div>
      </div>
    </DashboardShell>
  );
}
