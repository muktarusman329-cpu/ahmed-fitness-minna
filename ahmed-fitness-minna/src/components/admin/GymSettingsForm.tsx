"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useMemo,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { z } from "zod";
import { featureIconNames, type ImageAsset } from "@/config/schema";
import { gymSettingsSchema, type GymSettings } from "@/config/gym-settings";
import { isDisplayableImageSource, type ImagePurpose } from "@/config/storage";
import {
  getWebsiteSettingsPage,
  type WebsiteSettingsCategory,
} from "@/config/website-settings-pages";
import { AlertIcon, CheckCircleIcon, SpinnerIcon } from "@/components/ui/Icons";

type SettingsMode = "idle" | "saving" | "success" | "error";
type SettingsIssue = { path: string; message: string };
type HomepageTab = "hero" | "about" | "features" | "gallery" | "faqs" | "enquiry";

type FieldProps = {
  label: string;
  children: ReactNode;
  hint?: string;
  counter?: string;
  required?: boolean;
  className?: string;
};

type ImageKind = "logo" | "favicon" | "wide" | "social";

function Field({ label, children, hint, counter, required, className }: FieldProps) {
  return (
    <label className={`cms-field${className ? ` ${className}` : ""}`}>
      <span className="cms-field__top">
        <span className="cms-field__label">
          {label}
          {required ? <em aria-hidden="true">*</em> : null}
        </span>
        {counter ? <span className="cms-field__counter">{counter}</span> : null}
      </span>
      {children}
      {hint ? <small className="cms-field__hint">{hint}</small> : null}
    </label>
  );
}

function SettingsCard({
  eyebrow,
  title,
  description,
  actions,
  children,
  className,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`cms-card${className ? ` ${className}` : ""}`}>
      <header className="cms-card__head">
        <div>
          {eyebrow ? <p className="cms-settings__kicker">{eyebrow}</p> : null}
          <h2>{title}</h2>
          {description ? <p className="cms-card__description">{description}</p> : null}
        </div>
        {actions ? <div className="cms-card__actions">{actions}</div> : null}
      </header>
      <div className="cms-card__body">{children}</div>
    </section>
  );
}

function Toggle({
  checked,
  onChange,
  label,
  description,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  label: string;
  description?: string;
}) {
  return (
    <label className="cms-toggle">
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} />
      <span className="cms-toggle__track" aria-hidden="true">
        <span />
      </span>
      <span className="cms-toggle__copy">
        <strong>{label}</strong>
        {description ? <small>{description}</small> : null}
      </span>
    </label>
  );
}

function splitParagraphs(value: string): string[] {
  return value
    .split(/\r?\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);
}

function greatestCommonDivisor(a: number, b: number): number {
  return b === 0 ? a : greatestCommonDivisor(b, a % b);
}

function ratioLabel(width: number, height: number): string {
  if (width <= 0 || height <= 0) return "Aspect ratio pending";
  const divisor = greatestCommonDivisor(width, height);
  return `${width / divisor} : ${height / divisor}`;
}

async function uploadImageAsset(
  file: File,
  purpose: ImagePurpose,
  field: string,
): Promise<{ src: string; width: number | null; height: number | null }> {
  const body = new FormData();
  body.set("file", file);
  body.set("purpose", purpose);
  body.set("field", field);
  const response = await fetch("/api/storage/images", { method: "POST", body });
  const data = (await response.json().catch(() => null)) as
    | { ok?: boolean; message?: string; asset?: { src?: string; width?: number; height?: number } }
    | null;
  if (!response.ok || !data?.ok || !data.asset?.src) {
    throw new Error(data?.message || "The image could not be uploaded.");
  }
  return {
    src: data.asset.src,
    width: typeof data.asset.width === "number" ? data.asset.width : null,
    height: typeof data.asset.height === "number" ? data.asset.height : null,
  };
}

function ImageAssetEditor({
  label,
  description,
  value,
  onChange,
  kind = "wide",
  optional = true,
  uploadPurpose,
}: {
  label: string;
  description?: string;
  value: ImageAsset | null;
  onChange: (asset: ImageAsset | null) => void;
  kind?: ImageKind;
  optional?: boolean;
  uploadPurpose: ImagePurpose;
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const src = value?.src.trim() ?? "";
  const canPreview = isDisplayableImageSource(src) && src !== failedSrc;
  const previewRatio = kind === "favicon" ? "1 / 1" : kind === "logo" ? "16 / 6" : kind === "social" ? "1.91 / 1" : "16 / 9";

  function update(patch: Partial<ImageAsset>) {
    if (value) onChange({ ...value, ...patch });
  }

  async function handleUpload(file: File | undefined) {
    if (!file) return;
    setUploading(true);
    setUploadError("");
    try {
      const result = await uploadImageAsset(file, uploadPurpose, label);
      onChange({
        src: result.src,
        alt: value?.alt ?? "",
        width: result.width ?? value?.width ?? 0,
        height: result.height ?? value?.height ?? 0,
      });
    } catch (error) {
      setUploadError(error instanceof Error ? error.message : "The image could not be uploaded.");
    } finally {
      setUploading(false);
    }
  }

  if (!value) {
    return (
      <section className="cms-image cms-image--empty">
        <div className="cms-image__head">
          <div>
            <h3>{label}</h3>
            {description ? <p>{description}</p> : null}
          </div>
          <span className="cms-image__state">Not assigned</span>
        </div>
        <label className={`cms-image__assign${uploading ? " is-busy" : ""}`}>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            hidden
            disabled={uploading}
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              void handleUpload(file);
            }}
          />
          <span className="cms-image__assign-mark" aria-hidden="true">+</span>
          <span>
            <strong>{uploading ? "Uploading..." : "Upload image"}</strong>
            <small>JPEG, PNG or WebP up to 8 MB. Alt text can be added after upload.</small>
          </span>
        </label>
        {uploadError ? <p className="cms-field__hint" role="alert">{uploadError}</p> : null}
        <button
          className="cms-link-button"
          type="button"
          onClick={() => onChange({ src: "", alt: "", width: 0, height: 0 })}
        >
          Or enter an approved path manually
        </button>
      </section>
    );
  }

  return (
    <section className="cms-image is-assigned">
      <div className="cms-image__head">
        <div>
          <h3>{label}</h3>
          {description ? <p>{description}</p> : null}
        </div>
        <div className="cms-image__head-actions">
          <span className="cms-image__state is-ready">Assigned</span>
          {optional ? (
            <button className="cms-image__remove" type="button" onClick={() => onChange(null)}>
              Remove
            </button>
          ) : null}
        </div>
      </div>
      <div className={`cms-image__preview cms-image__preview--${kind}`} style={{ aspectRatio: previewRatio }}>
        {canPreview ? (
          <Image
            key={src}
            src={src}
            alt={value.alt || `${label} preview`}
            fill
            sizes="(max-width: 900px) 90vw, 460px"
            unoptimized={src.startsWith("/api/")}
            onError={() => setFailedSrc(src)}
          />
        ) : (
          <span className="cms-image__placeholder">
            {src ? "Preview unavailable for this path" : "Add or upload an image to preview it"}
          </span>
        )}
        <span className="cms-image__size-badge">
          {value.width > 0 && value.height > 0
            ? `${value.width} × ${value.height}px`
            : "Dimensions required"}
        </span>
      </div>
      <div className="cms-image__head-actions">
        <label className={`cms-link-button${uploading ? " is-busy" : ""}`}>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            hidden
            disabled={uploading}
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              void handleUpload(file);
            }}
          />
          {uploading ? "Uploading..." : "Upload replacement"}
        </label>
      </div>
      {uploadError ? <p className="cms-field__hint" role="alert">{uploadError}</p> : null}
      <div className="cms-grid cms-grid--asset">
        <Field label="Image source" hint="Upload above, or paste a local public path or approved Cloudinary URL.">
          <input
            className="cms-input"
            type="text"
            value={value.src}
            onChange={(event) => update({ src: event.target.value })}
            placeholder="/content/image.jpg"
            autoComplete="off"
            spellCheck={false}
          />
        </Field>
        <Field label="Alt text" hint="Describe the image for screen readers.">
          <input
            className="cms-input"
            type="text"
            value={value.alt}
            onChange={(event) => update({ alt: event.target.value })}
            placeholder="Members training at AHMED FITNESS"
          />
        </Field>
        <Field label="Display width" hint="Maximum rendered width in pixels.">
          <input
            className="cms-input"
            type="number"
            min={1}
            value={value.width || ""}
            onChange={(event) => update({ width: Number(event.target.value) })}
          />
        </Field>
        <Field label="Display height" hint="Combined with width to set the rendered aspect ratio.">
          <input
            className="cms-input"
            type="number"
            min={1}
            value={value.height || ""}
            onChange={(event) => update({ height: Number(event.target.value) })}
          />
        </Field>
      </div>
      <div className="cms-image__meta">
        <span>{ratioLabel(value.width, value.height)}</span>
        <span>Cropped to fill without stretching. The source file is not resized.</span>
      </div>
    </section>
  );
}

function FaviconEditor({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const canPreview = isDisplayableImageSource(value) && value !== failedSrc;

  async function handleUpload(file: File | undefined) {
    if (!file) return;
    setUploading(true);
    setUploadError("");
    try {
      const result = await uploadImageAsset(file, "branding-favicon", "Favicon");
      onChange(result.src);
    } catch (error) {
      setUploadError(error instanceof Error ? error.message : "The favicon could not be uploaded.");
    } finally {
      setUploading(false);
    }
  }

  return (
    <section className="cms-image cms-image--favicon is-assigned">
      <div className="cms-image__head">
        <div>
          <h3>Favicon</h3>
          <p>Browser tab, bookmark and metadata icon.</p>
        </div>
        <span className="cms-image__state">Required</span>
      </div>
      <div className="cms-image__favicon-row">
        <div className="cms-image__favicon-preview">
          {canPreview ? (
            <Image
              src={value}
              alt=""
              fill
              sizes="64px"
              unoptimized={value.startsWith("/api/")}
              onError={() => setFailedSrc(value)}
            />
          ) : (
            <span aria-hidden="true">AF</span>
          )}
        </div>
        <div>
          <Field
            label="Favicon path"
            hint="Upload a PNG/JPEG/WebP, or use a local path such as /content/favicon.png."
          >
            <input
              className="cms-input"
              type="text"
              value={value}
              onChange={(event) => onChange(event.target.value)}
              required
              autoComplete="off"
              spellCheck={false}
            />
          </Field>
          <label className={`cms-link-button${uploading ? " is-busy" : ""}`}>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              hidden
              disabled={uploading}
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                void handleUpload(file);
              }}
            />
            {uploading ? "Uploading..." : "Upload favicon"}
          </label>
          {uploadError ? <p className="cms-field__hint" role="alert">{uploadError}</p> : null}
        </div>
      </div>
    </section>
  );
}

type LegalPage = NonNullable<GymSettings["legal"]["privacy"]>;
type LegalSection = LegalPage["sections"][number];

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
    <section className={`cms-legal${enabled ? " is-published" : ""}`}>
      <header className="cms-legal__head">
        <div>
          <h3>{label}</h3>
          <p>{enabled ? "This page is enabled for the public website." : "This page is not published."}</p>
        </div>
        <Toggle
          checked={enabled}
          onChange={(checked) =>
            onChange(checked ? { title: "", intro: "", sections: [] } : undefined)
          }
          label={enabled ? "Published" : "Not published"}
        />
      </header>
      {enabled ? (
        <>
          <div className="cms-grid">
            <Field label={`${label} page title`} required>
              <input
                className="cms-input"
                value={page.title}
                onChange={(event) => onChange({ ...page, title: event.target.value })}
                maxLength={120}
              />
            </Field>
            <Field label={`${label} introduction`} counter={`${page.intro.length}/2000`}>
              <textarea
                className="cms-input cms-textarea"
                value={page.intro}
                onChange={(event) => onChange({ ...page, intro: event.target.value })}
                maxLength={2000}
              />
            </Field>
          </div>
          <div className="cms-collection">
            {page.sections.map((section, index) => (
              <article className="cms-collection-item" key={`legal-section-${index}`}>
                <div className="cms-collection-item__head">
                  <span className="cms-collection-item__index">Section {index + 1}</span>
                  <button
                    className="cms-link-button cms-link-button--danger"
                    type="button"
                    onClick={() =>
                      onChange({
                        ...page,
                        sections: page.sections.filter((_, sectionIndex) => sectionIndex !== index),
                      })
                    }
                  >
                    Remove
                  </button>
                </div>
                <div className="cms-grid">
                  <Field label="Section title" required>
                    <input
                      className="cms-input"
                      value={section.title}
                      onChange={(event) => updateSection(index, { title: event.target.value })}
                      maxLength={120}
                    />
                  </Field>
                  <Field label="Paragraphs" hint="Enter one paragraph per line.">
                    <textarea
                      className="cms-input cms-textarea"
                      value={section.paragraphs.join("\n")}
                      onChange={(event) =>
                        updateSection(index, { paragraphs: splitParagraphs(event.target.value) })
                      }
                    />
                  </Field>
                  <Field label="Bullet points" hint="Optional. Enter one bullet per line.">
                    <textarea
                      className="cms-input cms-textarea cms-textarea--short"
                      value={section.bullets?.join("\n") ?? ""}
                      onChange={(event) =>
                        updateSection(index, { bullets: splitParagraphs(event.target.value) })
                      }
                    />
                  </Field>
                </div>
              </article>
            ))}
          </div>
          {page.sections.length === 0 ? (
            <p className="cms-empty">No sections are configured for this page yet.</p>
          ) : null}
          <button
            className="cms-btn cms-btn--secondary"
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
      ) : null}
    </section>
  );
}

export function GymSettingsForm({
  section,
  initialSettings,
  initialRevision,
  siteUrl,
  canEdit,
}: {
  section: WebsiteSettingsCategory;
  initialSettings: GymSettings;
  initialRevision: number;
  siteUrl?: string | null;
  canEdit: boolean;
}) {
  const [settings, setSettings] = useState(initialSettings);
  const [savedSettings, setSavedSettings] = useState(initialSettings);
  const [revision, setRevision] = useState(initialRevision);
  const [mode, setMode] = useState<SettingsMode>("idle");
  const [message, setMessage] = useState("");
  const [issues, setIssues] = useState<SettingsIssue[]>([]);
  const [homepageTab, setHomepageTab] = useState<HomepageTab>("hero");
  const router = useRouter();
  const sectionTitle = getWebsiteSettingsPage(section)?.label ?? "settings";
  const dirty = useMemo(
    () => JSON.stringify(settings) !== JSON.stringify(savedSettings),
    [settings, savedSettings],
  );

  const homepageTabs: Array<{ id: HomepageTab; label: string; detail: string }> = [
    { id: "hero", label: "Hero", detail: "Headline and poster" },
    { id: "about", label: "About", detail: `${settings.about.paragraphs.length} paragraphs` },
    { id: "features", label: "Why choose us", detail: `${settings.features.length} features` },
    { id: "gallery", label: "Gallery", detail: `${settings.gallery.length} images` },
    { id: "faqs", label: "FAQs", detail: `${settings.faqs.length} questions` },
    { id: "enquiry", label: "Enquiry form", detail: settings.leadForm.enabled ? "Published" : "Hidden" },
  ];

  function updateSettings(update: (current: GymSettings) => GymSettings) {
    setSettings(update);
    setMode("idle");
    setMessage("");
    setIssues([]);
  }

  function updateBrand<K extends keyof GymSettings["brand"]>(key: K, value: GymSettings["brand"][K]) {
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

  function updateHero<K extends keyof GymSettings["hero"]>(key: K, value: GymSettings["hero"][K]) {
    updateSettings((current) => ({ ...current, hero: { ...current.hero, [key]: value } }));
  }

  function updateAbout<K extends keyof GymSettings["about"]>(key: K, value: GymSettings["about"][K]) {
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

  function moveNavigation(index: number, direction: -1 | 1) {
    updateSettings((current) => {
      const nextIndex = index + direction;
      if (nextIndex < 0 || nextIndex >= current.navigation.length) return current;
      const navigation = [...current.navigation];
      [navigation[index], navigation[nextIndex]] = [navigation[nextIndex], navigation[index]];
      return { ...current, navigation };
    });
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

  function updateSeo<K extends keyof GymSettings["seo"]>(key: K, value: GymSettings["seo"][K]) {
    updateSettings((current) => ({ ...current, seo: { ...current.seo, [key]: value } }));
  }

  function updateLegal(key: "privacy" | "terms", value: LegalPage | undefined) {
    updateSettings((current) => ({
      ...current,
      legal: { ...current.legal, [key]: value },
    }));
  }

  function handleTabKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    event.preventDefault();
    const nextIndex =
      event.key === "ArrowRight"
        ? (index + 1) % homepageTabs.length
        : (index - 1 + homepageTabs.length) % homepageTabs.length;
    const next = homepageTabs[nextIndex];
    setHomepageTab(next.id);
    document.getElementById(`cms-home-tab-${next.id}`)?.focus();
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canEdit) return;
    setMode("saving");
    setMessage("");
    setIssues([]);

    try {
      const validated = gymSettingsSchema.safeParse(settings);
      if (!validated.success) {
        const nextIssues = validated.error.issues.map((issue) => ({
          path: issue.path.length ? issue.path.join(".") : "settings",
          message: issue.message,
        }));
        setIssues(nextIssues);
        setMode("error");
        setMessage(
          `Review ${nextIssues.length} field${nextIssues.length === 1 ? "" : "s"} before saving.`,
        );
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
      setSavedSettings(snapshot.settings);
      setRevision(snapshot.revision);
      setMode("success");
      setMessage(`${sectionTitle} saved as revision #${snapshot.revision}.`);
      router.refresh();
    } catch (error) {
      setMode("error");
      setMessage(
        error instanceof Error ? error.message : "Website settings could not be saved.",
      );
    }
  }

  function discardChanges() {
    setSettings(savedSettings);
    setMode("idle");
    setMessage("Unsaved changes discarded.");
    setIssues([]);
  }

  function renderHomepageAbout() {
    return (
      <SettingsCard
        eyebrow="Homepage section"
        title="About AHMED FITNESS"
        description="This copy is shared by the homepage About section and the dedicated About page."
        actions={
          <Link className="cms-text-link" href="/admin/settings/branding">
            Manage About imagery
          </Link>
        }
      >
        <div className="cms-grid">
          <Field label="About section title">
            <input
              className="cms-input"
              value={settings.about.title}
              onChange={(event) => updateAbout("title", event.target.value)}
              maxLength={120}
            />
          </Field>
          <Field
            label="Short introduction"
            counter={`${settings.about.intro.length}/2000`}
            hint="Used as the lead paragraph on the About page."
          >
            <textarea
              className="cms-input cms-textarea"
              value={settings.about.intro}
              onChange={(event) => updateAbout("intro", event.target.value)}
              maxLength={2000}
            />
          </Field>
        </div>
        <Field
          label="About paragraphs"
          hint="Enter one paragraph per line. These paragraphs appear on both pages."
          counter={`${settings.about.paragraphs.length} paragraphs`}
        >
          <textarea
            className="cms-input cms-textarea cms-textarea--tall"
            value={settings.about.paragraphs.join("\n")}
            onChange={(event) =>
              updateAbout("paragraphs", splitParagraphs(event.target.value))
            }
          />
        </Field>
      </SettingsCard>
    );
  }

  function renderHomepagePanel() {
    if (homepageTab === "hero") {
      return (
        <>
          <SettingsCard
            eyebrow="Homepage section"
            title="Hero"
            description="The first statement visitors see when they land on the website."
          >
            <div className="cms-grid">
              <Field label="Headline" counter={`${settings.hero.headline.length}/160`}>
                <input
                  className="cms-input"
                  value={settings.hero.headline}
                  onChange={(event) => updateHero("headline", event.target.value)}
                  maxLength={160}
                />
              </Field>
              <Field label="Primary call-to-action label" counter={`${settings.hero.primaryCta.length}/80`}>
                <input
                  className="cms-input"
                  value={settings.hero.primaryCta}
                  onChange={(event) => updateHero("primaryCta", event.target.value)}
                  maxLength={80}
                />
              </Field>
              <Field label="Secondary call-to-action label" counter={`${settings.hero.secondaryCta.length}/80`}>
                <input
                  className="cms-input"
                  value={settings.hero.secondaryCta}
                  onChange={(event) => updateHero("secondaryCta", event.target.value)}
                  maxLength={80}
                />
              </Field>
            </div>
            <Field
              label="Hero description"
              counter={`${settings.hero.subtext.length}/2000`}
              hint="Keep this concise; it sits beneath the main headline."
            >
              <textarea
                className="cms-input cms-textarea"
                value={settings.hero.subtext}
                onChange={(event) => updateHero("subtext", event.target.value)}
                maxLength={2000}
              />
            </Field>
          </SettingsCard>
          <SettingsCard
            eyebrow="Homepage media"
            title="Hero poster"
            description="The approved image behind the homepage hero. Display dimensions control its rendered aspect ratio."
          >
            <ImageAssetEditor
              label="Homepage hero image"
              value={settings.hero.poster}
              onChange={(poster) => updateHero("poster", poster)}
              kind="wide"
              uploadPurpose="website-hero"
            />
          </SettingsCard>
        </>
      );
    }

    if (homepageTab === "about") return renderHomepageAbout();

    if (homepageTab === "features") {
      return (
        <SettingsCard
          eyebrow="Homepage section"
          title="Why choose us"
          description="Short proof points shown beneath the About section."
          actions={
            <button
              className="cms-btn cms-btn--secondary"
              type="button"
              onClick={() =>
                updateSettings((current) => ({
                  ...current,
                  features: [...current.features, { title: "", description: "", icon: "dumbbell" }],
                }))
              }
            >
              Add feature
            </button>
          }
        >
          {settings.features.length === 0 ? (
            <p className="cms-empty">No homepage features are configured.</p>
          ) : null}
          <div className="cms-collection">
            {settings.features.map((feature, index) => (
              <article className="cms-collection-item" key={`feature-${index}`}>
                <div className="cms-collection-item__head">
                  <span className="cms-collection-item__index">Feature {index + 1}</span>
                  <button
                    className="cms-link-button cms-link-button--danger"
                    type="button"
                    onClick={() =>
                      updateSettings((current) => ({
                        ...current,
                        features: current.features.filter((_, featureIndex) => featureIndex !== index),
                      }))
                    }
                  >
                    Remove
                  </button>
                </div>
                <div className="cms-grid">
                  <Field label="Feature title" required>
                    <input
                      className="cms-input"
                      value={feature.title}
                      onChange={(event) => updateFeature(index, { title: event.target.value })}
                      maxLength={100}
                    />
                  </Field>
                  <Field label="Feature icon">
                    <select
                      className="cms-input cms-select"
                      value={feature.icon}
                      onChange={(event) => {
                        const icon = featureIconNames.find((item) => item === event.target.value);
                        if (icon) updateFeature(index, { icon });
                      }}
                    >
                      {featureIconNames.map((icon) => (
                        <option key={icon} value={icon}>{icon}</option>
                      ))}
                    </select>
                  </Field>
                </div>
                <Field label="Feature description">
                  <textarea
                    className="cms-input cms-textarea"
                    value={feature.description}
                    onChange={(event) => updateFeature(index, { description: event.target.value })}
                    maxLength={1000}
                  />
                </Field>
              </article>
            ))}
          </div>
        </SettingsCard>
      );
    }

    if (homepageTab === "gallery") {
      return (
        <SettingsCard
          eyebrow="Homepage section"
          title="Gallery"
          description="Approved images shown in the public gallery. Candidate images are never selected automatically."
          actions={
            <button
              className="cms-btn cms-btn--secondary"
              type="button"
              onClick={() =>
                updateSettings((current) => ({
                  ...current,
                  gallery: [
                    ...current.gallery,
                    { id: crypto.randomUUID(), image: { src: "", alt: "", width: 0, height: 0 } },
                  ],
                }))
              }
            >
              Add image
            </button>
          }
        >
          {settings.gallery.length === 0 ? (
            <p className="cms-empty">No approved gallery images are configured.</p>
          ) : null}
          <div className="cms-collection">
            {settings.gallery.map((item, index) => (
              <article className="cms-collection-item" key={item.id}>
                <div className="cms-collection-item__head">
                  <span className="cms-collection-item__index">Gallery image {index + 1}</span>
                  <button
                    className="cms-link-button cms-link-button--danger"
                    type="button"
                    onClick={() =>
                      updateSettings((current) => ({
                        ...current,
                        gallery: current.gallery.filter((_, itemIndex) => itemIndex !== index),
                      }))
                    }
                  >
                    Remove image
                  </button>
                </div>
                <ImageAssetEditor
                  label={`Gallery image ${index + 1}`}
                  uploadPurpose="website-gallery"
                  value={item.image}
                  onChange={(image) => {
                    if (image) updateGalleryImage(index, image);
                  }}
                  kind="wide"
                  optional={false}
                />
              </article>
            ))}
          </div>
        </SettingsCard>
      );
    }

    if (homepageTab === "faqs") {
      return (
        <SettingsCard
          eyebrow="Homepage section"
          title="Frequently asked questions"
          description="Only saved questions are published."
          actions={
            <button
              className="cms-btn cms-btn--secondary"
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
          }
        >
          {settings.faqs.length === 0 ? (
            <p className="cms-empty">No homepage FAQs are configured.</p>
          ) : null}
          <div className="cms-collection">
            {settings.faqs.map((faq, index) => (
              <article className="cms-collection-item" key={`faq-${index}`}>
                <div className="cms-collection-item__head">
                  <span className="cms-collection-item__index">Question {index + 1}</span>
                  <button
                    className="cms-link-button cms-link-button--danger"
                    type="button"
                    onClick={() =>
                      updateSettings((current) => ({
                        ...current,
                        faqs: current.faqs.filter((_, faqIndex) => faqIndex !== index),
                      }))
                    }
                  >
                    Remove
                  </button>
                </div>
                <Field label="Question" required>
                  <input
                    className="cms-input"
                    value={faq.question}
                    onChange={(event) => updateFaq(index, "question", event.target.value)}
                    maxLength={300}
                  />
                </Field>
                <Field label="Answer" required>
                  <textarea
                    className="cms-input cms-textarea"
                    value={faq.answer}
                    onChange={(event) => updateFaq(index, "answer", event.target.value)}
                    maxLength={2000}
                  />
                </Field>
              </article>
            ))}
          </div>
        </SettingsCard>
      );
    }

    return (
      <SettingsCard
        eyebrow="Homepage section"
        title="Enquiry form"
        description="Control whether the homepage contact form is published and what visitors see after submitting."
      >
        <div className="cms-toggle-stack">
          <Toggle
            checked={settings.leadForm.enabled}
            onChange={(enabled) => updateLeadForm("enabled", enabled)}
            label="Publish the website enquiry form"
            description="When off, the form is hidden from the public homepage."
          />
          <Toggle
            checked={settings.leadForm.redirectToWhatsApp}
            onChange={(redirect) => updateLeadForm("redirectToWhatsApp", redirect)}
            label="Redirect submissions to WhatsApp"
            description="Requires a WhatsApp number in Contact information."
          />
        </div>
        {settings.leadForm.redirectToWhatsApp && !settings.contact.whatsappNumber ? (
          <p className="cms-inline-alert" role="status">
            <AlertIcon size={17} aria-hidden="true" />
            Add a WhatsApp number in <Link href="/admin/settings/contact">Contact information</Link> before saving.
          </p>
        ) : null}
        <div className="cms-grid">
          <Field label="Consent wording">
            <textarea
              className="cms-input cms-textarea"
              value={settings.leadForm.consent ?? ""}
              onChange={(event) => updateLeadForm("consent", event.target.value)}
              maxLength={1000}
            />
          </Field>
          <Field label="Success heading">
            <input
              className="cms-input"
              value={settings.leadForm.successTitle ?? ""}
              onChange={(event) => updateLeadForm("successTitle", event.target.value)}
              maxLength={120}
            />
          </Field>
          <Field label="Success message">
            <textarea
              className="cms-input cms-textarea"
              value={settings.leadForm.successBody ?? ""}
              onChange={(event) => updateLeadForm("successBody", event.target.value)}
              maxLength={1000}
            />
          </Field>
          <Field label="Already-submitted message">
            <textarea
              className="cms-input cms-textarea"
              value={settings.leadForm.alreadyBody ?? ""}
              onChange={(event) => updateLeadForm("alreadyBody", event.target.value)}
              maxLength={1000}
            />
          </Field>
        </div>
      </SettingsCard>
    );
  }

  function renderSection() {
    switch (section) {
      case "general":
        return (
          <>
            <SettingsCard
              eyebrow="Site identity"
              title="Business identity"
              description="These details identify AHMED FITNESS across navigation, metadata and the public website."
            >
              <div className="cms-grid">
                <Field label="Business / website name" required counter={`${settings.brand.name.length}/100`}>
                  <input
                    className="cms-input"
                    value={settings.brand.name}
                    onChange={(event) => updateBrand("name", event.target.value)}
                    maxLength={100}
                    required
                  />
                </Field>
                <Field label="Short brand name" required counter={`${settings.brand.shortName.length}/50`}>
                  <input
                    className="cms-input"
                    value={settings.brand.shortName}
                    onChange={(event) => updateBrand("shortName", event.target.value)}
                    maxLength={50}
                    required
                  />
                </Field>
              </div>
              <Field label="Brand tagline" required counter={`${settings.brand.tagline.length}/160`}>
                <input
                  className="cms-input"
                  value={settings.brand.tagline}
                  onChange={(event) => updateBrand("tagline", event.target.value)}
                  maxLength={160}
                  required
                />
              </Field>
            </SettingsCard>

            <SettingsCard
              eyebrow="About page"
              title="About content"
              description="The explanatory copy used by the public About page and the homepage About section."
              actions={<span className="cms-badge">{settings.about.paragraphs.length} paragraphs</span>}
            >
              <Field label="About page title" counter={`${settings.about.title.length}/120`}>
                <input
                  className="cms-input"
                  value={settings.about.title}
                  onChange={(event) => updateAbout("title", event.target.value)}
                  maxLength={120}
                />
              </Field>
              <Field
                label="Short introduction"
                hint="A concise lead paragraph for the About page."
                counter={`${settings.about.intro.length}/2000`}
              >
                <textarea
                  className="cms-input cms-textarea"
                  value={settings.about.intro}
                  onChange={(event) => updateAbout("intro", event.target.value)}
                  maxLength={2000}
                />
              </Field>
              <Field
                label="About paragraphs"
                hint="Enter one paragraph per line. Empty lines are ignored."
                counter={`${settings.about.paragraphs.length} paragraphs`}
              >
                <textarea
                  className="cms-input cms-textarea cms-textarea--tall"
                  value={settings.about.paragraphs.join("\n")}
                  onChange={(event) =>
                    updateAbout("paragraphs", splitParagraphs(event.target.value))
                  }
                />
              </Field>
            </SettingsCard>
          </>
        );

      case "branding":
        return (
          <>
            <SettingsCard
              eyebrow="Brand assets"
              title="Logo and favicon"
              description="Approved local assets used by the website header, authentication screens and browser metadata."
            >
              <div className="cms-brandmarks">
                <ImageAssetEditor
                  label="Brand logo"
                  description="Wide wordmarks require a ratio of at least 2:1 to replace the text logo."
                  value={settings.brand.logo}
                  onChange={(logo) => updateBrand("logo", logo)}
                  kind="logo"
                  uploadPurpose="branding-logo"
                />
                <FaviconEditor
                  value={settings.brand.favicon}
                  onChange={(value) => updateBrand("favicon", value)}
                />
              </div>
            </SettingsCard>

            <SettingsCard
              eyebrow="Identity palette"
              title="Brand colours"
              description="The live theme is derived from these colours and checked for accessibility when saved."
            >
              <div className="cms-color-grid">
                {([
                  ["primary", "Primary brand colour"],
                  ["accent", "Accent brand colour"],
                ] as const).map(([key, label]) => (
                  <div className="cms-color" key={key}>
                    <input
                      className="cms-color__picker"
                      type="color"
                      aria-label={label}
                      value={settings.colors[key]}
                      onChange={(event) => updateColor(key, event.target.value)}
                    />
                    <Field label={label} hint="Six-digit hexadecimal colour.">
                      <input
                        className="cms-input cms-input--mono"
                        value={settings.colors[key]}
                        onChange={(event) => updateColor(key, event.target.value)}
                        maxLength={7}
                        pattern="^#[0-9A-Fa-f]{6}$"
                      />
                    </Field>
                  </div>
                ))}
              </div>
            </SettingsCard>

            <SettingsCard
              eyebrow="Page imagery"
              title="Approved image library"
              description="Each image is referenced by an approved public path. Display width and height control the rendered size and aspect ratio without changing the source file."
            >
              <div className="cms-imagery-grid">
                <ImageAssetEditor
                  label="Contact background"
                  description="Used behind the public contact section."
                  value={settings.contact.backgroundImage ?? null}
                  onChange={updateContactBackgroundImage}
                  kind="wide"
                  uploadPurpose="website-hero"
                />
                <ImageAssetEditor
                  label="About primary image"
                  description="The lead image beside the About page copy."
                  value={settings.about.image}
                  onChange={(image) => updateAbout("image", image)}
                  kind="wide"
                  uploadPurpose="website-about"
                />
                <ImageAssetEditor
                  label="About secondary image"
                  description="The supporting image shown after the About copy. Its configured width and height determine the rendered frame."
                  value={settings.about.secondaryImage ?? null}
                  onChange={updateAboutSecondaryImage}
                  kind="wide"
                  uploadPurpose="website-about"
                />
              </div>
            </SettingsCard>
          </>
        );

      case "homepage":
        return (
          <div className="cms-home-editor">
            <div className="cms-tabs" role="tablist" aria-label="Homepage content sections">
              {homepageTabs.map((tab, index) => (
                <button
                  key={tab.id}
                  id={`cms-home-tab-${tab.id}`}
                  className={`cms-tab${homepageTab === tab.id ? " is-active" : ""}`}
                  type="button"
                  role="tab"
                  aria-selected={homepageTab === tab.id}
                  aria-controls={`cms-home-panel-${tab.id}`}
                  tabIndex={homepageTab === tab.id ? 0 : -1}
                  onClick={() => setHomepageTab(tab.id)}
                  onKeyDown={(event) => handleTabKeyDown(event, index)}
                >
                  <span>{tab.label}</span>
                  <small>{tab.detail}</small>
                </button>
              ))}
            </div>
            <div
              className="cms-home-panel"
              role="tabpanel"
              id={`cms-home-panel-${homepageTab}`}
              aria-labelledby={`cms-home-tab-${homepageTab}`}
            >
              {renderHomepagePanel()}
            </div>
          </div>
        );

      case "contact":
        return (
          <>
            <SettingsCard
              eyebrow="Contact channels"
              title="Business contact details"
              description="These values appear in the footer, contact section and structured business data."
            >
              <div className="cms-grid">
                <Field label="Phone number">
                  <input
                    className="cms-input"
                    type="tel"
                    value={settings.contact.phone}
                    onChange={(event) => updateContact("phone", event.target.value)}
                    maxLength={50}
                  />
                </Field>
                <Field label="Business email">
                  <input
                    className="cms-input"
                    type="email"
                    value={settings.contact.email}
                    onChange={(event) => updateContact("email", event.target.value)}
                  />
                </Field>
                <Field
                  label="WhatsApp number"
                  hint="Digits only, including the country code."
                >
                  <input
                    className="cms-input"
                    type="tel"
                    inputMode="numeric"
                    pattern="[0-9]{8,15}"
                    value={settings.contact.whatsappNumber}
                    onChange={(event) => updateContact("whatsappNumber", event.target.value)}
                    maxLength={15}
                  />
                </Field>
                <Field label="Map link" hint="A complete HTTP or HTTPS map URL.">
                  <input
                    className="cms-input"
                    type="url"
                    value={settings.contact.mapsUrl}
                    onChange={(event) => updateContact("mapsUrl", event.target.value)}
                  />
                </Field>
              </div>
              <Field label="Business address">
                <textarea
                  className="cms-input cms-textarea cms-textarea--short"
                  value={settings.contact.address}
                  onChange={(event) => updateContact("address", event.target.value)}
                  maxLength={500}
                />
              </Field>
            </SettingsCard>

            <SettingsCard
              eyebrow="Opening hours"
              title="Public opening schedule"
              description="Each row is published as an opening-hours entry. Add only the hours the gym actually operates."
              actions={
                <button
                  className="cms-btn cms-btn--secondary"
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
              }
            >
              {settings.hours.length === 0 ? (
                <p className="cms-empty">No opening hours are configured.</p>
              ) : null}
              <div className="cms-collection">
                {settings.hours.map((hour, index) => (
                  <article className="cms-collection-item cms-collection-item--hours" key={`hour-${index}`}>
                    <div className="cms-hour-row">
                      <Field label="Day">
                        <input
                          className="cms-input"
                          value={hour.day}
                          onChange={(event) => updateHour(index, "day", event.target.value)}
                          maxLength={40}
                          placeholder="Monday"
                        />
                      </Field>
                      <Field label="Opens">
                        <input
                          className="cms-input"
                          type="time"
                          value={hour.opens}
                          onChange={(event) => updateHour(index, "opens", event.target.value)}
                        />
                      </Field>
                      <Field label="Closes">
                        <input
                          className="cms-input"
                          type="time"
                          value={hour.closes}
                          onChange={(event) => updateHour(index, "closes", event.target.value)}
                        />
                      </Field>
                      <button
                        className="cms-link-button cms-link-button--danger cms-hour-row__remove"
                        type="button"
                        onClick={() =>
                          updateSettings((current) => ({
                            ...current,
                            hours: current.hours.filter((_, hourIndex) => hourIndex !== index),
                          }))
                        }
                      >
                        Remove
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            </SettingsCard>
          </>
        );

      case "social":
        return (
          <SettingsCard
            eyebrow="Public profiles"
            title="Social media links"
            description="Only saved links appear on the website. Use a complete HTTPS profile URL."
            actions={
              <button
                className="cms-btn cms-btn--secondary"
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
            }
          >
            {settings.socials.length === 0 ? (
              <p className="cms-empty">No social profiles are configured.</p>
            ) : null}
            <div className="cms-social-grid">
              {settings.socials.map((social, index) => (
                <article className="cms-social-card" key={`social-${index}`}>
                  <div className="cms-social-card__head">
                    <span className="cms-social-card__mark" aria-hidden="true">
                      {(social.label.trim() || "S").slice(0, 1).toUpperCase()}
                    </span>
                    <div>
                      <strong>{social.label.trim() || `Social link ${index + 1}`}</strong>
                      <small className={social.href.startsWith("http") ? "is-ready" : ""}>
                        {social.href.startsWith("http") ? "Published link" : "URL required"}
                      </small>
                    </div>
                    <button
                      className="cms-link-button cms-link-button--danger"
                      type="button"
                      onClick={() =>
                        updateSettings((current) => ({
                          ...current,
                          socials: current.socials.filter((_, socialIndex) => socialIndex !== index),
                        }))
                      }
                    >
                      Remove
                    </button>
                  </div>
                  <div className="cms-grid">
                    <Field label="Link label" required>
                      <input
                        className="cms-input"
                        value={social.label}
                        onChange={(event) => updateSocial(index, "label", event.target.value)}
                        maxLength={40}
                        placeholder="Instagram"
                      />
                    </Field>
                    <Field label="Profile URL" required>
                      <input
                        className="cms-input"
                        type="url"
                        value={social.href}
                        onChange={(event) => updateSocial(index, "href", event.target.value)}
                        placeholder="https://instagram.com/…"
                      />
                    </Field>
                  </div>
                  {social.href.startsWith("http") ? (
                    <a
                      className="cms-text-link cms-social-card__visit"
                      href={social.href}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Open profile
                    </a>
                  ) : null}
                </article>
              ))}
            </div>
          </SettingsCard>
        );

      case "seo": {
        let previewHost = "Website address not configured";
        if (siteUrl) {
          try {
            previewHost = new URL(siteUrl).host;
          } catch {
            previewHost = "Website address unavailable";
          }
        }
        return (
          <>
            <SettingsCard
              eyebrow="Search metadata"
              title="Search and social sharing"
              description="These values feed the existing page metadata and Open Graph preview."
            >
              <div className="cms-grid">
                <Field label="Website title" required counter={`${settings.seo.title.length}/120`}>
                  <input
                    className="cms-input"
                    value={settings.seo.title}
                    onChange={(event) => updateSeo("title", event.target.value)}
                    maxLength={120}
                    required
                  />
                </Field>
                <Field
                  label="Meta description"
                  required
                  counter={`${settings.seo.description.length}/400`}
                >
                  <textarea
                    className="cms-input cms-textarea"
                    value={settings.seo.description}
                    onChange={(event) => updateSeo("description", event.target.value)}
                    maxLength={400}
                    required
                  />
                </Field>
              </div>
              <p className="cms-note">
                Keyword metadata is not part of the current website configuration.
              </p>
            </SettingsCard>

            <SettingsCard
              eyebrow="Preview"
              title="Search result appearance"
              description="A live preview of the supported title and description. Search engines may rewrite either value in results."
            >
              <div className="cms-seo-preview">
                <span className="cms-seo-preview__host">{previewHost}</span>
                <strong>{settings.seo.title || settings.brand.name}</strong>
                <p>{settings.seo.description || settings.brand.tagline}</p>
              </div>
            </SettingsCard>

            <SettingsCard
              eyebrow="Social sharing"
              title="Open Graph metadata"
              description="Used when a page is shared on social platforms. The image is referenced by the existing metadata service."
            >
              <div className="cms-og-layout">
                <ImageAssetEditor
                  label="Social-sharing preview image"
                  description="Recommended as a wide landscape image."
                  value={settings.seo.ogImage}
                  onChange={(ogImage) => updateSeo("ogImage", ogImage)}
                  kind="social"
                  uploadPurpose="website-hero"
                />
                <div className="cms-social-preview">
                  <div className="cms-social-preview__media">
                    {settings.seo.ogImage && isDisplayableImageSource(settings.seo.ogImage.src) ? (
                      <Image
                        src={settings.seo.ogImage.src}
                        alt=""
                        fill
                        sizes="(max-width: 900px) 90vw, 420px"
                      />
                    ) : (
                      <span>{settings.brand.shortName}</span>
                    )}
                  </div>
                  <div className="cms-social-preview__copy">
                    <small>{previewHost}</small>
                    <strong>{settings.seo.title || settings.brand.name}</strong>
                    <p>{settings.seo.description || settings.brand.tagline}</p>
                  </div>
                </div>
              </div>
            </SettingsCard>
          </>
        );
      }

      case "navigation":
        return (
          <SettingsCard
            eyebrow="Public website"
            title="Navigation links"
            description="Destinations must be local paths such as /about or /contact. The order here is the order shown on the website."
            actions={
              <button
                className="cms-btn cms-btn--secondary"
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
            }
          >
            <div className="cms-nav-preview" aria-label="Navigation preview">
              <strong>{settings.brand.shortName}</strong>
              <span>
                {settings.navigation.length === 0
                  ? "No navigation links configured"
                  : settings.navigation.map((item) => item.label || "Untitled").join("  ·  ")}
              </span>
            </div>
            {settings.navigation.length === 0 ? (
              <p className="cms-empty">No public navigation links are configured.</p>
            ) : null}
            <div className="cms-collection">
              {settings.navigation.map((item, index) => (
                <article className="cms-collection-item cms-nav-item" key={`navigation-${index}`}>
                  <span className="cms-collection-item__index">{index + 1}</span>
                  <div className="cms-grid cms-nav-item__fields">
                    <Field label="Link label" required>
                      <input
                        className="cms-input"
                        value={item.label}
                        onChange={(event) => updateNavigation(index, "label", event.target.value)}
                        maxLength={50}
                      />
                    </Field>
                    <Field label="Local destination" required hint="Must begin with /.">
                      <input
                        className="cms-input cms-input--mono"
                        value={item.href}
                        onChange={(event) => updateNavigation(index, "href", event.target.value)}
                        maxLength={200}
                      />
                    </Field>
                  </div>
                  <div className="cms-nav-item__actions">
                    <button
                      className="cms-icon-button"
                      type="button"
                      aria-label={`Move ${item.label || "link"} up`}
                      disabled={index === 0}
                      onClick={() => moveNavigation(index, -1)}
                    >
                      ↑
                    </button>
                    <button
                      className="cms-icon-button"
                      type="button"
                      aria-label={`Move ${item.label || "link"} down`}
                      disabled={index === settings.navigation.length - 1}
                      onClick={() => moveNavigation(index, 1)}
                    >
                      ↓
                    </button>
                    <button
                      className="cms-link-button cms-link-button--danger"
                      type="button"
                      onClick={() =>
                        updateSettings((current) => ({
                          ...current,
                          navigation: current.navigation.filter((_, itemIndex) => itemIndex !== index),
                        }))
                      }
                    >
                      Remove
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </SettingsCard>
        );

      case "legal":
        return (
          <SettingsCard
            eyebrow="Published policies"
            title="Privacy and terms"
            description="Only enabled pages are published. Legal copy is edited as sections containing paragraphs and optional bullet points."
          >
            <div className="cms-legal-stack">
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
            </div>
          </SettingsCard>
        );
    }
  }

  return (
    <form className="cms-form" onSubmit={save} noValidate>
      <fieldset
        disabled={!canEdit}
        style={{ border: 0, margin: 0, padding: 0, minWidth: 0 }}
      >
        {renderSection()}
      </fieldset>

      <div className={`cms-savebar${dirty || mode !== "idle" ? " is-active" : ""}${mode === "error" ? " is-error" : ""}${mode === "success" ? " is-success" : ""}`}>
        <div className="cms-savebar__status" aria-live="polite">
          {mode === "saving" ? (
            <SpinnerIcon size={18} aria-hidden="true" />
          ) : mode === "success" ? (
            <CheckCircleIcon size={18} aria-hidden="true" />
          ) : mode === "error" ? (
            <AlertIcon size={18} aria-hidden="true" />
          ) : (
            <span className={`cms-savebar__dot${dirty ? " is-dirty" : ""}`} aria-hidden="true" />
          )}
          <div>
            <strong>
              {!canEdit
                ? "Read-only access"
                : mode === "saving"
                  ? "Saving changes"
                  : mode === "success"
                    ? "Saved"
                    : mode === "error"
                      ? "Not saved"
                      : dirty
                        ? "Unsaved changes"
                        : "Settings up to date"}
            </strong>
            <p>
              {!canEdit
                ? "Your account can view these settings but cannot change them."
                : message ||
                  (dirty
                    ? "Review your edits, then save to update the shared website record."
                    : revision > 0
                      ? `Saved revision #${revision} is the current published configuration.`
                      : "No database save yet. Saving will publish the first stored revision of this configuration.")}
            </p>
            {issues.length > 0 ? (
              <ul className="cms-savebar__issues">
                {issues.slice(0, 6).map((issue, index) => (
                  <li key={`${issue.path}-${index}`}>
                    <span>{issue.path.replaceAll(".", " · ")}</span>
                    {issue.message}
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        </div>
        {canEdit ? (
          <div className="cms-savebar__actions">
            {dirty && mode !== "saving" ? (
              <button className="cms-btn cms-btn--ghost" type="button" onClick={discardChanges}>
                Discard
              </button>
            ) : null}
            <button
              className="cms-btn cms-btn--primary"
              type="submit"
              disabled={mode === "saving" || !dirty}
            >
              {mode === "saving" ? "Saving…" : `Save ${sectionTitle.toLowerCase()}`}
            </button>
          </div>
        ) : null}
      </div>
    </form>
  );
}

const gymSettingsSnapshotSchema = z.object({
  settings: gymSettingsSchema,
  revision: z.number().int().min(1),
  updatedAt: z.string().nullable(),
});
