import {
  WebsiteSettingsNavigation,
  WebsiteSettingsOverview,
} from "@/components/admin/WebsiteSettingsWorkspace";
import { DashboardShell } from "@/components/auth/DashboardShell";
import { getContent } from "@/server/content";
import { getGymSettings } from "@/server/gym-settings";
import { requirePagePermission } from "@/server/authz";

export default async function AdminSettingsPage() {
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
        <WebsiteSettingsNavigation active="overview" />
        <div className="website-settings-main">
          <div className="website-settings-section-heading">
            <div>
              <span className="website-settings-kicker">WEBSITE WORKSPACE</span>
              <h2>Configuration overview</h2>
            </div>
            <p>
              Changes are validated and saved to the shared gym settings record. Approved image
              paths must be entered explicitly.
            </p>
          </div>
          <WebsiteSettingsOverview
            settings={snapshot.settings}
            revision={snapshot.revision}
            updatedAt={snapshot.updatedAt}
          />
        </div>
      </div>
    </DashboardShell>
  );
}
