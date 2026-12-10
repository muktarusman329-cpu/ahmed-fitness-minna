import Image from "next/image";
import Link from "next/link";
import type { GymSettings } from "@/config/gym-settings";
import {
  websiteSettingsPages,
  type WebsiteSettingsCategory,
  type WebsiteSettingsPage,
} from "@/config/website-settings-pages";
import { SettingsGlyph } from "@/components/admin/SettingsGlyph";
import { ArrowRightIcon, ArrowUpRightIcon } from "@/components/ui/Icons";

const savedDateFormatter = new Intl.DateTimeFormat("en-NG", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Africa/Lagos",
});

function formatSavedAt(updatedAt: string | null) {
  if (!updatedAt) return "No database save yet";
  const date = new Date(updatedAt);
  return Number.isNaN(date.getTime()) ? "Unavailable" : `${savedDateFormatter.format(date)} WAT`;
}

export function WebsiteSettingsHeader({
  eyebrow,
  title,
  description,
  revision,
  updatedAt,
}: {
  eyebrow: string;
  title: string;
  description: string;
  revision: number;
  updatedAt: string | null;
}) {
  const isPersisted = updatedAt !== null;

  return (
    <header className="cms-settings__header">
      <div className="cms-settings__heading">
        <p className="cms-settings__eyebrow">
          <span aria-hidden="true">AF</span>
          {eyebrow}
        </p>
        <h1>{title}</h1>
        <p className="cms-settings__description">{description}</p>
      </div>
      <div className="cms-settings__meta">
        <span className="cms-settings__badge">
          <span className="cms-settings__status-dot" data-persisted={isPersisted} aria-hidden="true" />
          {isPersisted ? `Revision #${revision}` : "Deployment defaults"}
        </span>
        <span className="cms-settings__saved">{formatSavedAt(updatedAt)}</span>
        <Link className="cms-settings__site-link" href="/">
          View live site
          <ArrowUpRightIcon size="micro" />
        </Link>
      </div>
    </header>
  );
}

type CategorySnapshot = {
  page: WebsiteSettingsPage;
  configured: boolean;
  summary: string;
};

function describeCategory(settings: GymSettings, pageId: WebsiteSettingsCategory): CategorySnapshot | null {
  const page = websiteSettingsPages.find((entry) => entry.id === pageId);
  if (!page || page.id === "overview") return null;

  const summaries: Record<WebsiteSettingsCategory, { configured: boolean; summary: string }> = {
    general: {
      configured: Boolean(
        settings.brand.name.trim() &&
          settings.brand.tagline.trim() &&
          settings.about.title.trim() &&
          settings.about.intro.trim(),
      ),
      summary: `${settings.about.paragraphs.length} About paragraph${
        settings.about.paragraphs.length === 1 ? "" : "s"
      }`,
    },
    branding: {
      configured: Boolean(settings.brand.logo || settings.brand.favicon),
      summary: `${settings.brand.logo ? "Logo set" : "No logo"} · ${
        settings.about.secondaryImage ? "Secondary image set" : "No secondary image"
      }`,
    },
    homepage: {
      configured: Boolean(
        settings.hero.headline.trim() &&
          (settings.features.length > 0 ||
            settings.faqs.length > 0 ||
            settings.gallery.length > 0),
      ),
      summary: `${settings.features.length} features · ${settings.faqs.length} FAQs · ${
        (settings.hero.poster ? 1 : 0) + settings.hero.slides.length
      } hero images`,
    },
    footer: {
      configured: Boolean(
        settings.footer.cta.headline.trim() && settings.footer.statement.trim(),
      ),
      summary: `${settings.footer.cta.image ? "Banner image set" : "No banner image"} · ${
        settings.footer.statement ? "Statement set" : "No statement"
      }`,
    },
    contact: {
      configured: Boolean(
        settings.contact.phone.trim() &&
          settings.contact.email.trim() &&
          settings.hours.length > 0,
      ),
      summary: `${settings.hours.length} opening-hour rows · ${
        settings.contact.mapsUrl ? "Map link set" : "No map link"
      }`,
    },
    social: {
      configured: settings.socials.length > 0,
      summary: `${settings.socials.length} published link${settings.socials.length === 1 ? "" : "s"}`,
    },
    seo: {
      configured: Boolean(settings.seo.title.trim() && settings.seo.description.trim()),
      summary: `${settings.seo.description.length} character description · ${
        settings.seo.ogImage ? "Sharing image set" : "No sharing image"
      }`,
    },
    navigation: {
      configured: settings.navigation.length > 0,
      summary: `${settings.navigation.length} public navigation link${
        settings.navigation.length === 1 ? "" : "s"
      }`,
    },
    legal: {
      configured: Boolean(settings.legal.privacy || settings.legal.terms),
      summary: `${settings.legal.privacy ? "Privacy published" : "Privacy not set"} · ${
        settings.legal.terms ? "Terms published" : "Terms not set"
      }`,
    },
  };

  return { page, ...summaries[pageId] };
}

export function WebsiteSettingsOverview({
  settings,
  revision,
  updatedAt,
  canEdit,
}: {
  settings: GymSettings;
  revision: number;
  updatedAt: string | null;
  canEdit: boolean;
}) {
  const isPersisted = updatedAt !== null;
  const categoryIds = websiteSettingsPages
    .filter((page): page is WebsiteSettingsPage & { id: WebsiteSettingsCategory } => page.id !== "overview")
    .map((page) => page.id);
  const categories = categoryIds
    .map((id) => describeCategory(settings, id))
    .filter((entry): entry is CategorySnapshot => entry !== null);
  const configuredCount = categories.filter((entry) => entry.configured).length;
  const imageCount =
    settings.gallery.length +
    (settings.brand.logo ? 1 : 0) +
    (settings.about.image ? 1 : 0) +
    (settings.about.secondaryImage ? 1 : 0) +
    (settings.hero.poster ? 1 : 0) +
    settings.hero.slides.length +
    (settings.footer.cta.image ? 1 : 0) +
    (settings.seo.ogImage ? 1 : 0) +
    (settings.contact.backgroundImage ? 1 : 0);

  return (
    <div className="cms-overview">
      <section className="cms-overview__identity" aria-labelledby="cms-site-identity">
        <div className="cms-overview__identity-mark" aria-hidden="true">
          {settings.brand.logo ? (
            <Image
              src={settings.brand.logo.src}
              alt=""
              width={settings.brand.logo.width}
              height={settings.brand.logo.height}
            />
          ) : (
            <span>{settings.brand.shortName.slice(0, 2).toUpperCase()}</span>
          )}
        </div>
        <div className="cms-overview__identity-copy">
          <p className="cms-settings__kicker">Current website identity</p>
          <h2 id="cms-site-identity">{settings.brand.name}</h2>
          <p>{settings.brand.tagline}</p>
          <div className="cms-overview__chips">
            <span>{settings.brand.shortName}</span>
            <span>{settings.navigation.length} navigation links</span>
            <span>{settings.socials.length} social links</span>
          </div>
        </div>
        <dl className="cms-overview__facts">
          <div>
            <dt>Configuration source</dt>
            <dd>{isPersisted ? "Saved website settings" : "Deployment defaults"}</dd>
          </div>
          <div>
            <dt>Revision</dt>
            <dd>{revision > 0 ? `#${revision}` : "Not yet saved"}</dd>
          </div>
          <div>
            <dt>Last saved</dt>
            <dd>{formatSavedAt(updatedAt)}</dd>
          </div>
          <div>
            <dt>Areas configured</dt>
            <dd>{configuredCount} of {categories.length}</dd>
          </div>
        </dl>
      </section>

      <section className="cms-overview__section" aria-labelledby="cms-areas-title">
        <div className="cms-overview__section-head">
          <div>
            <p className="cms-settings__kicker">
              {canEdit ? "Edit your website" : "Review your website"}
            </p>
            <h2 id="cms-areas-title">Configuration areas</h2>
          </div>
          <p>
            {canEdit
              ? "Every area writes to the same persisted settings record."
              : "Every area reads from the same persisted settings record."}
          </p>
        </div>
        <div className="cms-overview__grid">
          {categories.map(({ page, configured, summary }) => (
            <Link className="cms-category" href={page.href} key={page.id}>
              <span className="cms-category__icon" aria-hidden="true">
                <SettingsGlyph name={page.icon} size="control" />
              </span>
              <span className="cms-category__copy">
                <span className="cms-category__title">
                  <strong>{page.label}</strong>
                  <span className={`cms-category__state${configured ? " is-ready" : ""}`}>
                    {configured ? "Configured" : "Needs content"}
                  </span>
                </span>
                <small>{page.description}</small>
                <span className="cms-category__summary">{summary}</span>
              </span>
              <span className="cms-category__arrow" aria-hidden="true"><ArrowRightIcon size="micro" /></span>
            </Link>
          ))}
        </div>
      </section>

      <div className="cms-overview__lower">
        <section className="cms-panel" aria-labelledby="cms-publishing-title">
          <div className="cms-panel__head">
            <span className="cms-panel__icon" aria-hidden="true">
              <SettingsGlyph name="overview" size="control" />
            </span>
            <div>
              <p className="cms-settings__kicker">Publishing model</p>
              <h2 id="cms-publishing-title">Saved directly to the live record</h2>
            </div>
          </div>
          <dl className="cms-panel__facts">
            <div>
              <dt>Public delivery</dt>
              <dd>Public pages compose the saved settings record when they render.</dd>
            </div>
            <div>
              <dt>Release process</dt>
              <dd>No separate draft, approval or scheduled-publishing queue is configured.</dd>
            </div>
            <div>
              <dt>Last confirmed save</dt>
              <dd>{formatSavedAt(updatedAt)}</dd>
            </div>
          </dl>
          <Link className="cms-panel__link" href="/admin/settings/general">
            Review core identity
            <span aria-hidden="true"><ArrowRightIcon size="micro" /></span>
          </Link>
        </section>

        <section className="cms-panel" aria-labelledby="cms-inventory-title">
          <div className="cms-panel__head">
            <span className="cms-panel__icon" aria-hidden="true">
              <SettingsGlyph name="layout" size="control" />
            </span>
            <div>
              <p className="cms-settings__kicker">Recorded content</p>
              <h2 id="cms-inventory-title">Published inventory</h2>
            </div>
          </div>
          <div className="cms-inventory">
            <div><strong>{imageCount}</strong><span>Approved images</span></div>
            <div><strong>{settings.features.length}</strong><span>Homepage features</span></div>
            <div><strong>{settings.faqs.length}</strong><span>FAQs</span></div>
            <div><strong>{settings.hours.length}</strong><span>Opening-hour rows</span></div>
            <div><strong>{settings.socials.length}</strong><span>Social links</span></div>
            <div><strong>{settings.navigation.length}</strong><span>Navigation links</span></div>
          </div>
          <Link className="cms-panel__link" href="/admin/settings/homepage">
            Open homepage content
            <span aria-hidden="true"><ArrowRightIcon size="micro" /></span>
          </Link>
        </section>
      </div>
    </div>
  );
}
