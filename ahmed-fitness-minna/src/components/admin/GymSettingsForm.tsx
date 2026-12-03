"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { z } from "zod";
import { featureIconNames, type ImageAsset } from "@/config/schema";
import { gymSettingsSchema, type GymSettings } from "@/config/gym-settings";
import {
  getWebsiteSettingsPage,
  type WebsiteSettingsCategory,
} from "@/config/website-settings-pages";

type SettingsMode = "idle" | "saving" | "success" | "error";
type SettingsFieldProps = { label: string; children: ReactNode; hint?: string };
type LegalPage = NonNullable<GymSettings["legal"]["privacy"]>;
type LegalSection = LegalPage["sections"][number];

function SettingsField({ label, children, hint }: SettingsFieldProps) {
  return (
    <label className="settings-field">
      <span>{label}</span>
      {children}
      {hint ? <small>{hint}</small> : null}
    </label>
  );
}

function SettingsGroup({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <fieldset className="settings-fieldset">
      <legend>{title}</legend>
      {description ? <p className="settings-hint">{description}</p> : null}
      {children}
    </fieldset>
  );
}

function splitParagraphs(value: string): string[] {
  return value
    .split(/\r?\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);
}

function ImageAssetEditor({
  label,
  value,
  onChange,
  dimensionHint,
}: {
  label: string;
  value: ImageAsset | null;
  onChange: (asset: ImageAsset | null) => void;
  dimensionHint?: string;
}) {
  function update<K extends keyof ImageAsset>(key: K, next: ImageAsset[K]) {
    if (value) onChange({ ...value, [key]: next });
  }

  return (
    <fieldset className="settings-fieldset settings-fieldset--nested">
      <legend>{label}</legend>
      <label className="settings-check">
        <input
          type="checkbox"
          checked={value !== null}
          onChange={(event) =>
            onChange(
              event.target.checked
                ? { src: "", alt: "", width: 0, height: 0 }
                : null,
            )
          }
        />
        Assign an approved image
      </label>
      <p className="settings-hint">
        Enter the exact local image path and alt text. No image is selected automatically.
      </p>
      {dimensionHint ? <p className="settings-hint">{dimensionHint}</p> : null}
      {value ? (
        <div className="settings-grid settings-grid--asset">
          <SettingsField label={`${label} path`}>
            <input
              className="auth-input"
              type="text"
              value={value.src}
              onChange={(event) => update("src", event.target.value)}
              autoComplete="off"
            />
          </SettingsField>
          <SettingsField label={`${label} alt text`}>
            <input
              className="auth-input"
              type="text"
              value={value.alt}
              onChange={(event) => update("alt", event.target.value)}
            />
          </SettingsField>
          <SettingsField label={`${label} width`}>
            <input
              className="auth-input"
              type="number"
              min={1}
              value={value.width || ""}
              onChange={(event) => update("width", Number(event.target.value))}
            />
          </SettingsField>
          <SettingsField label={`${label} height`}>
            <input
              className="auth-input"
              type="number"
              min={1}
              value={value.height || ""}
              onChange={(event) => update("height", Number(event.target.value))}
            />
          </SettingsField>
        </div>
      ) : null}
    </fieldset>
  );
}

function LegalPageEditor({
  label,
  value,
  onChange,
}: {
  label: string;
  value: LegalPage | undefined;
  onChange: (page: LegalPage | undefined) => void;
}) {
  const enabled = value !== undefined;
  const page = value ?? { title: "", intro: "", sections: [] };

  function updateSection(index: number, patch: Partial<LegalSection>) {
    onChange({
      ...page,
      sections: page.sections.map((section, sectionIndex) =>
        sectionIndex === index ? { ...section, ...patch } : section,
      ),
    });
  }

  return (
    <fieldset className="settings-fieldset settings-fieldset--nested">
      <legend>{label}</legend>
      <label className="settings-check">
        <input
          type="checkbox"
          checked={enabled}
          onChange={(event) =>
            onChange(
              event.target.checked
                ? { title: "", intro: "", sections: [] }
                : undefined,
            )
          }
        />
        Publish this page
      </label>
      {enabled ? (
        <>
          <div className="settings-grid">
            <SettingsField label={`${label} page title`}>
              <input
                className="auth-input"
                value={page.title}
                onChange={(event) => onChange({ ...page, title: event.target.value })}
              />
            </SettingsField>
            <SettingsField label={`${label} introduction`}>
              <textarea
                className="auth-input settings-textarea"
                value={page.intro}
                onChange={(event) => onChange({ ...page, intro: event.target.value })}
              />
            </SettingsField>
          </div>
          {page.sections.map((section, index) => (
            <div className="settings-array-card" key={`section-${index}`}>
              <div className="settings-grid">
                <SettingsField label={`${label} section ${index + 1} title`}>
                  <input
                    className="auth-input"
                    value={section.title}
                    onChange={(event) => updateSection(index, { title: event.target.value })}
                  />
                </SettingsField>
                <SettingsField
                  label={`${label} section ${index + 1} paragraphs`}
                  hint="Enter one paragraph per line."
                >
                  <textarea
                    className="auth-input settings-textarea"
                    value={section.paragraphs.join("\n")}
                    onChange={(event) =>
                      updateSection(index, { paragraphs: splitParagraphs(event.target.value) })
                    }
                  />
                </SettingsField>
                <SettingsField
                  label={`${label} section ${index + 1} bullet points`}
                  hint="Optional. Enter one bullet point per line."
                >
                  <textarea
                    className="auth-input settings-textarea"
                    value={section.bullets?.join("\n") ?? ""}
                    onChange={(event) =>
                      updateSection(index, { bullets: splitParagraphs(event.target.value) })
                    }
                  />
                </SettingsField>
              </div>
              <button
                className="settings-remove"
                type="button"
                onClick={() =>
                  onChange({
                    ...page,
                    sections: page.sections.filter((_, sectionIndex) => sectionIndex !== index),
                  })
                }
              >
                Remove section
              </button>
            </div>
          ))}
          {page.sections.length === 0 ? (
            <p className="settings-empty">No sections are configured for this page yet.</p>
          ) : null}
          <button
            className="settings-secondary"
            type="button"
            onClick={() =>
              onChange({
                ...page,
                sections: [...page.sections, { title: "", paragraphs: [] }],
              })
            }
          >
            Add section
          </button>
        </>
      ) : (
        <p className="settings-hint">This legal page is not published.</p>
      )}
    </fieldset>
  );
}

export function GymSettingsForm({
  section,
  initialSettings,
  initialRevision,
}: {
  section: WebsiteSettingsCategory;
  initialSettings: GymSettings;
  initialRevision: number;
}) {
  const [settings, setSettings] = useState(initialSettings);
  const [revision, setRevision] = useState(initialRevision);
  const [mode, setMode] = useState<SettingsMode>("idle");
  const [message, setMessage] = useState("");
  const sectionTitle = getWebsiteSettingsPage(section)?.label ?? "settings";

  function updateSettings(update: (current: GymSettings) => GymSettings) {
    setSettings(update);
    setMode("idle");
    setMessage("");
  }

  function updateBrand<K extends keyof GymSettings["brand"]>(
    key: K,
    value: GymSettings["brand"][K],
  ) {
    updateSettings((current) => ({ ...current, brand: { ...current.brand, [key]: value } }));
  }

  function updateContact<K extends keyof GymSettings["contact"]>(
    key: K,
    value: GymSettings["contact"][K],
  ) {
    updateSettings((current) => ({ ...current, contact: { ...current.contact, [key]: value } }));
  }

  function updateColor(key: keyof GymSettings["colors"], value: string) {
    updateSettings((current) => ({
      ...current,
      colors: { ...current.colors, [key]: value.toUpperCase() },
    }));
  }

  function updateHero<K extends keyof GymSettings["hero"]>(
    key: K,
    value: GymSettings["hero"][K],
  ) {
    updateSettings((current) => ({ ...current, hero: { ...current.hero, [key]: value } }));
  }

  function updateAbout<K extends keyof GymSettings["about"]>(
    key: K,
    value: GymSettings["about"][K],
  ) {
    updateSettings((current) => ({ ...current, about: { ...current.about, [key]: value } }));
  }

  function updateContactBackgroundImage(image: ImageAsset | null) {
    updateSettings((current) => {
      const contact = { ...current.contact };
      if (image) contact.backgroundImage = image;
      else delete contact.backgroundImage;
      return { ...current, contact };
    });
  }

  function updateAboutSecondaryImage(image: ImageAsset | null) {
    updateSettings((current) => {
      const about = { ...current.about };
      if (image) about.secondaryImage = image;
      else delete about.secondaryImage;
      return { ...current, about };
    });
  }

  function updateHour(index: number, key: "day" | "opens" | "closes", value: string) {
    updateSettings((current) => ({
      ...current,
      hours: current.hours.map((hour, hourIndex) =>
        hourIndex === index ? { ...hour, [key]: value } : hour,
      ),
    }));
  }

  function updateSocial(index: number, key: "label" | "href", value: string) {
    updateSettings((current) => ({
      ...current,
      socials: current.socials.map((social, socialIndex) =>
        socialIndex === index ? { ...social, [key]: value } : social,
      ),
    }));
  }

  function updateNavigation(index: number, key: "label" | "href", value: string) {
    updateSettings((current) => ({
      ...current,
      navigation: current.navigation.map((item, itemIndex) =>
        itemIndex === index ? { ...item, [key]: value } : item,
      ),
    }));
  }

  function updateFeature(index: number, patch: Partial<GymSettings["features"][number]>) {
    updateSettings((current) => ({
      ...current,
      features: current.features.map((feature, featureIndex) =>
        featureIndex === index ? { ...feature, ...patch } : feature,
      ),
    }));
  }

  function updateFaq(index: number, key: "question" | "answer", value: string) {
    updateSettings((current) => ({
      ...current,
      faqs: current.faqs.map((faq, faqIndex) =>
        faqIndex === index ? { ...faq, [key]: value } : faq,
      ),
    }));
  }

  function updateGalleryImage(index: number, image: ImageAsset) {
    updateSettings((current) => ({
      ...current,
      gallery: current.gallery.map((item, itemIndex) =>
        itemIndex === index ? { ...item, image } : item,
      ),
    }));
  }

  function updateLeadForm<K extends keyof GymSettings["leadForm"]>(
    key: K,
    value: GymSettings["leadForm"][K],
  ) {
    updateSettings((current) => ({
      ...current,
      leadForm: { ...current.leadForm, [key]: value },
    }));
  }

  function updateSeo<K extends keyof GymSettings["seo"]>(
    key: K,
    value: GymSettings["seo"][K],
  ) {
    updateSettings((current) => ({ ...current, seo: { ...current.seo, [key]: value } }));
  }

  function updateLegal(key: "privacy" | "terms", value: LegalPage | undefined) {
    updateSettings((current) => ({
      ...current,
      legal: { ...current.legal, [key]: value },
    }));
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMode("saving");
    setMessage("");

    try {
      const validated = gymSettingsSchema.safeParse(settings);
      if (!validated.success) {
        setMode("error");
        setMessage("Review this settings area. Required details and approved local image paths must be valid.");
        return;
      }

      const response = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ revision, settings: validated.data }),
      });
      const payload: unknown = await response.json();

      if (!response.ok) {
        const errorMessage =
          typeof payload === "object" &&
          payload !== null &&
          "message" in payload &&
          typeof payload.message === "string"
            ? payload.message
            : "Website settings could not be saved.";
        throw new Error(errorMessage);
      }

      const snapshot = gymSettingsSnapshotSchema.parse(payload);
      setSettings(snapshot.settings);
      setRevision(snapshot.revision);
      setMode("success");
      setMessage(`${sectionTitle} saved.`);
    } catch (error) {
      setMode("error");
      setMessage(
        error instanceof Error ? error.message : "Website settings could not be saved.",
      );
    }
  }

  function renderSection() {
    switch (section) {
      case "general":
        return (
          <SettingsGroup
            title="Business identity and description"
            description="These details identify your gym across the public website."
          >
            <div className="settings-grid">
              <SettingsField label="Business / website name">
                <input
                  className="auth-input"
                  value={settings.brand.name}
                  onChange={(event) => updateBrand("name", event.target.value)}
                  maxLength={100}
                  required
                />
              </SettingsField>
              <SettingsField label="Short brand name">
                <input
                  className="auth-input"
                  value={settings.brand.shortName}
                  onChange={(event) => updateBrand("shortName", event.target.value)}
                  maxLength={50}
                  required
                />
              </SettingsField>
              <SettingsField label="Tagline">
                <input
                  className="auth-input"
                  value={settings.brand.tagline}
                  onChange={(event) => updateBrand("tagline", event.target.value)}
                  maxLength={160}
                  required
                />
              </SettingsField>
              <SettingsField label="About page title">
                <input
                  className="auth-input"
                  value={settings.about.title}
                  onChange={(event) => updateAbout("title", event.target.value)}
                  maxLength={120}
                />
              </SettingsField>
              <SettingsField label="Business description">
                <textarea
                  className="auth-input settings-textarea"
                  value={settings.about.intro}
                  onChange={(event) => updateAbout("intro", event.target.value)}
                  maxLength={2000}
                />
              </SettingsField>
              <SettingsField
                label="About page paragraphs"
                hint="Enter one paragraph per line."
              >
                <textarea
                  className="auth-input settings-textarea"
                  value={settings.about.paragraphs.join("\n")}
                  onChange={(event) =>
                    updateAbout("paragraphs", splitParagraphs(event.target.value))
                  }
                />
              </SettingsField>
            </div>
          </SettingsGroup>
        );
      case "branding":
        return (
          <SettingsGroup
            title="Brand assets and appearance"
            description="Only approved local image paths can be published."
          >
            <div className="settings-grid">
              <SettingsField
                label="Favicon path"
                hint="Use an approved local path such as /content/favicon.png."
              >
                <input
                  className="auth-input"
                  value={settings.brand.favicon}
                  onChange={(event) => updateBrand("favicon", event.target.value)}
                  required
                />
              </SettingsField>
              <SettingsField label="Primary brand color">
                <input
                  className="auth-input settings-color"
                  type="color"
                  value={settings.colors.primary}
                  onChange={(event) => updateColor("primary", event.target.value)}
                />
              </SettingsField>
              <SettingsField label="Accent brand color">
                <input
                  className="auth-input settings-color"
                  type="color"
                  value={settings.colors.accent}
                  onChange={(event) => updateColor("accent", event.target.value)}
                />
              </SettingsField>
            </div>
            <ImageAssetEditor
              label="Brand logo"
              value={settings.brand.logo}
              onChange={(logo) => updateBrand("logo", logo)}
            />
            <ImageAssetEditor
              label="Contact section background"
              value={settings.contact.backgroundImage ?? null}
              onChange={updateContactBackgroundImage}
            />
            <ImageAssetEditor
              label="About page primary image"
              value={settings.about.image}
              onChange={(image) => updateAbout("image", image)}
              dimensionHint="Display sizing: width sets the maximum container width; width and height set its aspect ratio. The image is cropped to fill without stretching, and the original file is not resized."
            />
            <ImageAssetEditor
              label="About page secondary image"
              value={settings.about.secondaryImage ?? null}
              onChange={updateAboutSecondaryImage}
              dimensionHint="Display sizing: width sets the maximum container width; width and height set its aspect ratio. The image is cropped to fill without stretching, and the original file is not resized."
            />
          </SettingsGroup>
        );
      case "homepage":
        return (
          <>
            <SettingsGroup title="Homepage hero">
              <div className="settings-grid">
                <SettingsField label="Hero headline">
                  <input
                    className="auth-input"
                    value={settings.hero.headline}
                    onChange={(event) => updateHero("headline", event.target.value)}
                    maxLength={160}
                  />
                </SettingsField>
                <SettingsField label="Hero description">
                  <textarea
                    className="auth-input settings-textarea"
                    value={settings.hero.subtext}
                    onChange={(event) => updateHero("subtext", event.target.value)}
                    maxLength={2000}
                  />
                </SettingsField>
                <SettingsField label="Primary call-to-action label">
                  <input
                    className="auth-input"
                    value={settings.hero.primaryCta}
                    onChange={(event) => updateHero("primaryCta", event.target.value)}
                    maxLength={80}
                  />
                </SettingsField>
                <SettingsField label="Secondary call-to-action label">
                  <input
                    className="auth-input"
                    value={settings.hero.secondaryCta}
                    onChange={(event) => updateHero("secondaryCta", event.target.value)}
                    maxLength={80}
                  />
                </SettingsField>
              </div>
              <ImageAssetEditor
                label="Homepage hero image"
                value={settings.hero.poster}
                onChange={(poster) => updateHero("poster", poster)}
              />
            </SettingsGroup>

            <SettingsGroup title="Homepage features">
              <div className="settings-array__heading">
                <p>Only saved features are published.</p>
                <button
                  className="settings-secondary"
                  type="button"
                  onClick={() =>
                    updateSettings((current) => ({
                      ...current,
                      features: [
                        ...current.features,
                        { title: "", description: "", icon: "dumbbell" },
                      ],
                    }))
                  }
                >
                  Add feature
                </button>
              </div>
              {settings.features.length === 0 ? (
                <p className="settings-empty">No homepage features are configured.</p>
              ) : null}
              {settings.features.map((feature, index) => (
                <div className="settings-array-card" key={`feature-${index}`}>
                  <div className="settings-grid">
                    <SettingsField label="Feature title">
                      <input
                        className="auth-input"
                        value={feature.title}
                        onChange={(event) =>
                          updateFeature(index, { title: event.target.value })
                        }
                      />
                    </SettingsField>
                    <SettingsField label="Feature description">
                      <textarea
                        className="auth-input settings-textarea"
                        value={feature.description}
                        onChange={(event) =>
                          updateFeature(index, { description: event.target.value })
                        }
                      />
                    </SettingsField>
                    <SettingsField label="Feature icon">
                      <select
                        className="auth-input"
                        value={feature.icon}
                        onChange={(event) => {
                          const icon = featureIconNames.find(
                            (item) => item === event.target.value,
                          );
                          if (icon) updateFeature(index, { icon });
                        }}
                      >
                        {featureIconNames.map((icon) => (
                          <option key={icon} value={icon}>{icon}</option>
                        ))}
                      </select>
                    </SettingsField>
                  </div>
                  <button
                    className="settings-remove"
                    type="button"
                    onClick={() =>
                      updateSettings((current) => ({
                        ...current,
                        features: current.features.filter(
                          (_, featureIndex) => featureIndex !== index,
                        ),
                      }))
                    }
                  >
                    Remove feature
                  </button>
                </div>
              ))}
            </SettingsGroup>

            <SettingsGroup title="Homepage FAQs">
              <div className="settings-array__heading">
                <p>Only saved questions are published.</p>
                <button
                  className="settings-secondary"
                  type="button"
                  onClick={() =>
                    updateSettings((current) => ({
                      ...current,
                      faqs: [...current.faqs, { question: "", answer: "" }],
                    }))
                  }
                >
                  Add question
                </button>
              </div>
              {settings.faqs.length === 0 ? (
                <p className="settings-empty">No homepage FAQs are configured.</p>
              ) : null}
              {settings.faqs.map((faq, index) => (
                <div className="settings-array-card" key={`faq-${index}`}>
                  <SettingsField label="Question">
                    <input
                      className="auth-input"
                      value={faq.question}
                      onChange={(event) =>
                        updateFaq(index, "question", event.target.value)
                      }
                    />
                  </SettingsField>
                  <SettingsField label="Answer">
                    <textarea
                      className="auth-input settings-textarea"
                      value={faq.answer}
                      onChange={(event) => updateFaq(index, "answer", event.target.value)}
                    />
                  </SettingsField>
                  <button
                    className="settings-remove"
                    type="button"
                    onClick={() =>
                      updateSettings((current) => ({
                        ...current,
                        faqs: current.faqs.filter((_, faqIndex) => faqIndex !== index),
                      }))
                    }
                  >
                    Remove question
                  </button>
                </div>
              ))}
            </SettingsGroup>

            <SettingsGroup title="Homepage gallery">
              <p className="settings-hint">
                Add only image paths you have explicitly approved. Existing candidate images are
                never selected automatically.
              </p>
              <button
                className="settings-secondary"
                type="button"
                onClick={() =>
                  updateSettings((current) => ({
                    ...current,
                    gallery: [
                      ...current.gallery,
                      {
                        id: crypto.randomUUID(),
                        image: { src: "", alt: "", width: 0, height: 0 },
                      },
                    ],
                  }))
                }
              >
                Add approved gallery image
              </button>
              {settings.gallery.length === 0 ? (
                <p className="settings-empty">No approved gallery images are configured.</p>
              ) : null}
              {settings.gallery.map((item, index) => (
                <div className="settings-array-card" key={item.id}>
                  <ImageAssetEditor
                    label={`Gallery image ${index + 1}`}
                    value={item.image}
                    onChange={(image) => {
                      if (image) updateGalleryImage(index, image);
                    }}
                  />
                  <button
                    className="settings-remove"
                    type="button"
                    onClick={() =>
                      updateSettings((current) => ({
                        ...current,
                        gallery: current.gallery.filter(
                          (_, itemIndex) => itemIndex !== index,
                        ),
                      }))
                    }
                  >
                    Remove gallery image
                  </button>
                </div>
              ))}
            </SettingsGroup>

            <SettingsGroup title="Website enquiry form">
              <label className="settings-check">
                <input
                  type="checkbox"
                  checked={settings.leadForm.enabled}
                  onChange={(event) => updateLeadForm("enabled", event.target.checked)}
                />
                Publish the website enquiry form
              </label>
              <div className="settings-grid">
                <SettingsField label="Enquiry consent wording">
                  <textarea
                    className="auth-input settings-textarea"
                    value={settings.leadForm.consent ?? ""}
                    onChange={(event) => updateLeadForm("consent", event.target.value)}
                  />
                </SettingsField>
                <SettingsField label="Success heading">
                  <input
                    className="auth-input"
                    value={settings.leadForm.successTitle ?? ""}
                    onChange={(event) => updateLeadForm("successTitle", event.target.value)}
                  />
                </SettingsField>
                <SettingsField label="Success message">
                  <textarea
                    className="auth-input settings-textarea"
                    value={settings.leadForm.successBody ?? ""}
                    onChange={(event) => updateLeadForm("successBody", event.target.value)}
                  />
                </SettingsField>
                <SettingsField label="Already submitted message">
                  <textarea
                    className="auth-input settings-textarea"
                    value={settings.leadForm.alreadyBody ?? ""}
                    onChange={(event) => updateLeadForm("alreadyBody", event.target.value)}
                  />
                </SettingsField>
              </div>
              <label className="settings-check">
                <input
                  type="checkbox"
                  checked={settings.leadForm.redirectToWhatsApp}
                  onChange={(event) =>
                    updateLeadForm("redirectToWhatsApp", event.target.checked)
                  }
                />
                Redirect enquiry submissions to the configured WhatsApp number
              </label>
            </SettingsGroup>
          </>
        );
      case "contact":
        return (
          <>
            <SettingsGroup title="Business contact and location">
              <div className="settings-grid">
                <SettingsField label="Phone number">
                  <input
                    className="auth-input"
                    type="tel"
                    value={settings.contact.phone}
                    onChange={(event) => updateContact("phone", event.target.value)}
                  />
                </SettingsField>
                <SettingsField
                  label="WhatsApp number"
                  hint="Digits only, including the country code."
                >
                  <input
                    className="auth-input"
                    type="tel"
                    value={settings.contact.whatsappNumber}
                    onChange={(event) => updateContact("whatsappNumber", event.target.value)}
                  />
                </SettingsField>
                <SettingsField label="Business email">
                  <input
                    className="auth-input"
                    type="email"
                    value={settings.contact.email}
                    onChange={(event) => updateContact("email", event.target.value)}
                  />
                </SettingsField>
                <SettingsField label="Address">
                  <textarea
                    className="auth-input settings-textarea"
                    value={settings.contact.address}
                    onChange={(event) => updateContact("address", event.target.value)}
                  />
                </SettingsField>
                <SettingsField label="Map link">
                  <input
                    className="auth-input"
                    type="url"
                    value={settings.contact.mapsUrl}
                    onChange={(event) => updateContact("mapsUrl", event.target.value)}
                  />
                </SettingsField>
              </div>
            </SettingsGroup>
            <SettingsGroup title="Opening hours">
              <div className="settings-array__heading">
                <p>Keep the public opening schedule current.</p>
                <button
                  className="settings-secondary"
                  type="button"
                  onClick={() =>
                    updateSettings((current) => ({
                      ...current,
                      hours: [...current.hours, { day: "", opens: "", closes: "" }],
                    }))
                  }
                >
                  Add hours
                </button>
              </div>
              {settings.hours.length === 0 ? (
                <p className="settings-empty">No opening hours are configured.</p>
              ) : null}
              {settings.hours.map((hour, index) => (
                <div className="settings-array-card" key={`${hour.day}-${index}`}>
                  <div className="settings-grid settings-grid--hours">
                    <SettingsField label="Day">
                      <input
                        className="auth-input"
                        value={hour.day}
                        onChange={(event) => updateHour(index, "day", event.target.value)}
                      />
                    </SettingsField>
                    <SettingsField label="Opens">
                      <input
                        className="auth-input"
                        type="time"
                        value={hour.opens}
                        onChange={(event) => updateHour(index, "opens", event.target.value)}
                      />
                    </SettingsField>
                    <SettingsField label="Closes">
                      <input
                        className="auth-input"
                        type="time"
                        value={hour.closes}
                        onChange={(event) => updateHour(index, "closes", event.target.value)}
                      />
                    </SettingsField>
                  </div>
                  <button
                    className="settings-remove"
                    type="button"
                    onClick={() =>
                      updateSettings((current) => ({
                        ...current,
                        hours: current.hours.filter((_, hourIndex) => hourIndex !== index),
                      }))
                    }
                  >
                    Remove hours
                  </button>
                </div>
              ))}
            </SettingsGroup>
          </>
        );
      case "social":
        return (
          <SettingsGroup
            title="Social profiles"
            description="These links are reused by the public website. Use a complete HTTPS profile URL."
          >
            <div className="settings-array__heading">
              <p>Only saved links appear on the website.</p>
              <button
                className="settings-secondary"
                type="button"
                onClick={() =>
                  updateSettings((current) => ({
                    ...current,
                    socials: [...current.socials, { label: "", href: "" }],
                  }))
                }
              >
                Add social link
              </button>
            </div>
            {settings.socials.length === 0 ? (
              <p className="settings-empty">No social profiles are configured.</p>
            ) : null}
            {settings.socials.map((social, index) => (
              <div className="settings-array-card" key={`${social.label}-${index}`}>
                <div className="settings-grid">
                  <SettingsField label="Link label">
                    <input
                      className="auth-input"
                      value={social.label}
                      onChange={(event) => updateSocial(index, "label", event.target.value)}
                    />
                  </SettingsField>
                  <SettingsField label="Social profile URL">
                    <input
                      className="auth-input"
                      type="url"
                      value={social.href}
                      onChange={(event) => updateSocial(index, "href", event.target.value)}
                    />
                  </SettingsField>
                </div>
                <button
                  className="settings-remove"
                  type="button"
                  onClick={() =>
                    updateSettings((current) => ({
                      ...current,
                      socials: current.socials.filter(
                        (_, socialIndex) => socialIndex !== index,
                      ),
                    }))
                  }
                >
                  Remove social link
                </button>
              </div>
            ))}
          </SettingsGroup>
        );
      case "seo":
        return (
          <SettingsGroup
            title="Search and social metadata"
            description="These values are used by the existing page metadata and social preview."
          >
            <div className="settings-grid">
              <SettingsField label="Website title">
                <input
                  className="auth-input"
                  value={settings.seo.title}
                  onChange={(event) => updateSeo("title", event.target.value)}
                  maxLength={120}
                  required
                />
              </SettingsField>
              <SettingsField label="Meta description">
                <textarea
                  className="auth-input settings-textarea"
                  value={settings.seo.description}
                  onChange={(event) => updateSeo("description", event.target.value)}
                  maxLength={400}
                  required
                />
              </SettingsField>
            </div>
            <ImageAssetEditor
              label="Social-sharing preview image"
              value={settings.seo.ogImage}
              onChange={(ogImage) => updateSeo("ogImage", ogImage)}
            />
          </SettingsGroup>
        );
      case "navigation":
        return (
          <SettingsGroup
            title="Public website navigation"
            description="Navigation destinations must be local paths such as /about or /contact."
          >
            <div className="settings-array__heading">
              <p>Order the links as they should appear on the website.</p>
              <button
                className="settings-secondary"
                type="button"
                onClick={() =>
                  updateSettings((current) => ({
                    ...current,
                    navigation: [...current.navigation, { label: "", href: "/" }],
                  }))
                }
              >
                Add navigation link
              </button>
            </div>
            {settings.navigation.length === 0 ? (
              <p className="settings-empty">No public navigation links are configured.</p>
            ) : null}
            {settings.navigation.map((item, index) => (
              <div className="settings-array-card" key={`${item.href}-${index}`}>
                <div className="settings-grid">
                  <SettingsField label="Link label">
                    <input
                      className="auth-input"
                      value={item.label}
                      onChange={(event) => updateNavigation(index, "label", event.target.value)}
                    />
                  </SettingsField>
                  <SettingsField label="Local destination">
                    <input
                      className="auth-input"
                      value={item.href}
                      onChange={(event) => updateNavigation(index, "href", event.target.value)}
                    />
                  </SettingsField>
                </div>
                <button
                  className="settings-remove"
                  type="button"
                  onClick={() =>
                    updateSettings((current) => ({
                      ...current,
                      navigation: current.navigation.filter(
                        (_, itemIndex) => itemIndex !== index,
                      ),
                    }))
                  }
                >
                  Remove navigation link
                </button>
              </div>
            ))}
          </SettingsGroup>
        );
      case "legal":
        return (
          <SettingsGroup
            title="Published legal pages"
            description="Only enabled pages are published. Enter one paragraph or optional bullet point per line."
          >
            <LegalPageEditor
              label="Privacy notice"
              value={settings.legal.privacy}
              onChange={(privacy) => updateLegal("privacy", privacy)}
            />
            <LegalPageEditor
              label="Terms of service"
              value={settings.legal.terms}
              onChange={(terms) => updateLegal("terms", terms)}
            />
          </SettingsGroup>
        );
    }
  }

  return (
    <form className="admin-settings-form website-settings-form" onSubmit={save}>
      {renderSection()}
      <div className="settings-save website-settings-save">
        <p
          className={`settings-feedback${mode === "error" ? " settings-feedback--error" : ""}`}
          role={mode === "error" ? "alert" : "status"}
          aria-live="polite"
        >
          {message}
        </p>
        <button className="auth-submit" type="submit" disabled={mode === "saving"}>
          {mode === "saving" ? "Saving…" : `Save ${sectionTitle.toLowerCase()}`}
        </button>
      </div>
    </form>
  );
}

const gymSettingsSnapshotSchema = z.object({
  settings: gymSettingsSchema,
  revision: z.number().int().min(1),
  updatedAt: z.string().nullable(),
});
