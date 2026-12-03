import {
  WebsiteSettingsHeader,
  WebsiteSettingsOverview,
} from "@/components/admin/WebsiteSettingsWorkspace";
import { WebsiteSettingsNav } from "@/components/admin/WebsiteSettingsNav";
import { DashboardShell } from "@/components/auth/DashboardShell";
import { getContent } from "@/server/content";
import { getGymSettings } from "@/server/gym-settings";
import { hasPermission } from "@/lib/authorization";
import { requirePagePermission } from "@/server/authz";

export default async function AdminSettingsPage() {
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
          eyebrow="Website workspace"
          title="Website control centre"
          description="Review the identity, content and publishing state of the public AHMED FITNESS website. Changes save directly to the shared website record."
          revision={snapshot.revision}
          updatedAt={snapshot.updatedAt}
        />
        <div className="cms-settings__layout">
          <WebsiteSettingsNav active="overview" />
          <main className="cms-settings__main">
            <WebsiteSettingsOverview
              settings={snapshot.settings}
              revision={snapshot.revision}
              updatedAt={snapshot.updatedAt}
              canEdit={canEdit}
            />
          </main>
        </div>
      </div>
    </DashboardShell>
  );
}
