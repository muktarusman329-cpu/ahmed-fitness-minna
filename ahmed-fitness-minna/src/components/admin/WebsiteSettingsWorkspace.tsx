import Link from "next/link";
import type { GymSettings } from "@/config/gym-settings";
import {
  websiteSettingsPages,
  type WebsiteSettingsPageId,
} from "@/config/website-settings-pages";

export function WebsiteSettingsNavigation({
  active,
}: {
  active: WebsiteSettingsPageId;
}) {
  return (
    <nav className="website-settings-nav" aria-label="Website settings sections">
      <p className="website-settings-nav__heading">Configuration</p>
      {websiteSettingsPages.map((page, index) => (
        <Link
          key={page.id}
          className={`website-settings-nav__link${page.id === active ? " is-active" : ""}`}
          href={page.href}
          aria-current={page.id === active ? "page" : undefined}
        >
          <span className="website-settings-nav__index" aria-hidden="true">
            {String(index + 1).padStart(2, "0")}
          </span>
          <span className="website-settings-nav__copy">
            <strong>{page.label}</strong>
            <small>{page.description}</small>
          </span>
        </Link>
      ))}
    </nav>
  );
}

export function WebsiteSettingsOverview({
  settings,
  revision,
  updatedAt,
}: {
  settings: GymSettings;
  revision: number;
  updatedAt: string | null;
}) {
  const isPersisted = updatedAt !== null;

  return (
    <div className="website-settings-overview">
      <section className="website-settings-status" aria-label="Website configuration status">
        <div className="website-settings-status__identity">
          <span className="website-settings-kicker">CURRENT WEBSITE IDENTITY</span>
          <h2>{settings.brand.name}</h2>
          <p>{settings.brand.tagline}</p>
        </div>
        <div className="website-settings-status__details">
          <div>
            <span>Configuration source</span>
            <strong>{isPersisted ? "Saved website settings" : "Deployment defaults"}</strong>
          </div>
          <div>
            <span>Revision</span>
            <strong>{revision > 0 ? `#${revision}` : "Not yet saved"}</strong>
          </div>
          <div>
            <span>Last saved</span>
            <strong>
              {updatedAt
                ? new Date(updatedAt).toLocaleString()
                : "No database changes yet"}
            </strong>
          </div>
        </div>
      </section>

      <section className="website-settings-categories" aria-labelledby="settings-categories-title">
        <div className="website-settings-section-heading">
          <div>
            <span className="website-settings-kicker">EDIT YOUR WEBSITE</span>
            <h2 id="settings-categories-title">Choose a settings area</h2>
          </div>
          <p>Each area has its own page and saves through the existing settings service.</p>
        </div>
        <div className="website-settings-category-grid">
          {websiteSettingsPages.slice(1).map((page, index) => (
            <Link
              className="website-settings-category"
              href={page.href}
              key={page.id}
            >
              <span className="website-settings-category__index">
                {String(index + 1).padStart(2, "0")}
              </span>
              <span>
                <strong>{page.label}</strong>
                <small>{page.description}</small>
              </span>
              <span className="website-settings-category__arrow" aria-hidden="true">→</span>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
