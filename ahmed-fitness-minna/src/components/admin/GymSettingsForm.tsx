"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useId,
  useMemo,
  useState,
  type FormEvent,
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
import {
  AlertIcon,
  CheckCircleIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  PlusIcon,
  SpinnerIcon,
} from "@/components/ui/Icons";
import { useToast } from "@/components/ui/ToastProvider";
import { Button } from "@/components/ui/Button";
import { Field, fieldIds } from "@/components/ui/Field";
import { Feedback } from "@/components/ui/Feedback";
import { Select } from "@/components/ui/Select";
import { Tabs } from "@/components/ui/Tabs";
import { TextInput } from "@/components/ui/TextInput";
import { Textarea } from "@/components/ui/Textarea";
import { MAX_HERO_SLIDES } from "@/lib/hero-slides";

type SettingsMode = "idle" | "saving" | "success" | "error";
type SettingsIssue = { path: string; message: string };
type HomepageTab = "hero" | "about" | "features" | "gallery" | "faqs" | "enquiry";

type ImageKind = "logo" | "favicon" | "wide" | "social";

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

/** First validation message recorded for a settings path, e.g. "brand.name". */
function issueFor(issues: SettingsIssue[], path?: string): string | undefined {
  if (!path) return undefined;
  return issues.find((issue) => issue.path === path)?.message;
}

function ImageAssetEditor({
  label,
  description,
  value,
  onChange,
  kind = "wide",
  optional = true,
  uploadPurpose,
  path,
  issues = [],
}: {
  label: string;
  description?: string;
  value: ImageAsset | null;
  onChange: (asset: ImageAsset | null) => void;
  kind?: ImageKind;
  optional?: boolean;
  uploadPurpose: ImagePurpose;
  /** Settings path prefix used to bind validation errors to the controls. */
  path?: string;
  issues?: SettingsIssue[];
}) {
  const uid = useId();
  const uploadErrorId = `${uid}-upload-error`;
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
        <label className={`cms-image__assign${uploading ? " is-busy" : ""}`} htmlFor={`${uid}-assign`}>
          <input
            id={`${uid}-assign`}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            hidden
            disabled={uploading}
            aria-describedby={uploadError ? uploadErrorId : undefined}
            aria-invalid={uploadError ? true : undefined}
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              void handleUpload(file);
            }}
          />
          <span className="cms-image__assign-mark" aria-hidden="true"><PlusIcon size="caption" /></span>
          <span>
            <strong>{uploading ? "Uploading..." : "Upload image"}</strong>
            <small>JPEG, PNG or WebP up to 8 MB. Alt text can be added after upload.</small>
          </span>
        </label>
        {uploadError ? (
          <Feedback tone="error" id={uploadErrorId} className="cms-field__error" icon={false}>
            {uploadError}
          </Feedback>
        ) : null}
        <Button
          variant="ghost"
          className="cms-link-button"
          onClick={() => onChange({ src: "", alt: "", width: 0, height: 0 })}
        >
          Or enter an approved path manually
        </Button>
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
            <Button variant="danger" className="cms-image__remove" onClick={() => onChange(null)}>
              Remove
            </Button>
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
        <label className={`cms-link-button${uploading ? " is-busy" : ""}`} htmlFor={`${uid}-replace`}>
          <input
            id={`${uid}-replace`}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            hidden
            disabled={uploading}
            aria-describedby={uploadError ? uploadErrorId : undefined}
            aria-invalid={uploadError ? true : undefined}
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              void handleUpload(file);
            }}
          />
          {uploading ? "Uploading..." : "Upload replacement"}
        </label>
      </div>
      {uploadError ? (
        <Feedback tone="error" id={uploadErrorId} className="cms-field__error" icon={false}>
          {uploadError}
        </Feedback>
      ) : null}
      <div className="cms-grid cms-grid--asset">
        <Field
          id={`${uid}-src`}
          className="cms-field"
          label="Image source"
          hint="Upload above, or paste a local public path or approved Cloudinary URL."
          error={issueFor(issues, path ? `${path}.src` : undefined)}
        >
          <TextInput
            id={`${uid}-src`}
            className="cms-input"
            type="text"
            value={value.src}
            onChange={(event) => update({ src: event.target.value })}
            placeholder="/content/image.jpg"
            autoComplete="off"
            spellCheck={false}
          />
        </Field>
        <Field
          id={`${uid}-alt`}
          className="cms-field"
          label="Alt text"
          hint="Describe the image for screen readers."
          error={issueFor(issues, path ? `${path}.alt` : undefined)}
        >
          <TextInput
            id={`${uid}-alt`}
            className="cms-input"
            type="text"
            value={value.alt}
            onChange={(event) => update({ alt: event.target.value })}
            placeholder="Members training at LAMAR FITNESS"
          />
        </Field>
        <Field
          id={`${uid}-width`}
          className="cms-field"
          label="Display width"
          hint="Maximum rendered width in pixels."
          error={issueFor(issues, path ? `${path}.width` : undefined)}
        >
          <TextInput
            id={`${uid}-width`}
            className="cms-input"
            type="number"
            min={1}
            value={value.width || ""}
            onChange={(event) => update({ width: Number(event.target.value) })}
          />
        </Field>
        <Field
          id={`${uid}-height`}
          className="cms-field"
          label="Display height"
          hint="Combined with width to set the rendered aspect ratio."
          error={issueFor(issues, path ? `${path}.height` : undefined)}
        >
          <TextInput
            id={`${uid}-height`}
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
  path = "brand.favicon",
  issues = [],
}: {
  value: string;
  onChange: (value: string) => void;
  path?: string;
  issues?: SettingsIssue[];
}) {
  const uid = useId();
  const uploadErrorId = `${uid}-upload-error`;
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
            id={`${uid}-path`}
            className="cms-field"
            label="Favicon path"
            hint="Upload a PNG/JPEG/WebP, or use a local path such as /content/favicon.png."
            error={issueFor(issues, path)}
          >
            <TextInput
              id={`${uid}-path`}
              className="cms-input"
              type="text"
              value={value}
              onChange={(event) => onChange(event.target.value)}
              required
              autoComplete="off"
              spellCheck={false}
            />
          </Field>
          <label className={`cms-link-button${uploading ? " is-busy" : ""}`} htmlFor={`${uid}-file`}>
            <input
              id={`${uid}-file`}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              hidden
              disabled={uploading}
              aria-describedby={uploadError ? uploadErrorId : undefined}
              aria-invalid={uploadError ? true : undefined}
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                void handleUpload(file);
              }}
            />
            {uploading ? "Uploading..." : "Upload favicon"}
          </label>
          {uploadError ? (
            <Feedback tone="error" id={uploadErrorId} className="cms-field__error" icon={false}>
              {uploadError}
            </Feedback>
          ) : null}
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
  path,
  issues = [],
}: {
  label: string;
  value: LegalPage | undefined;
  onChange: (page: LegalPage | undefined) => void;
  /** Settings path of this page, e.g. "legal.privacy". */
  path: string;
  issues?: SettingsIssue[];
}) {
  const uid = useId();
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
            <Field
              id={`${uid}-title`}
              className="cms-field"
              label={`${label} page title`}
              required
              error={issueFor(issues, `${path}.title`)}
            >
              <TextInput
                id={`${uid}-title`}
                className="cms-input"
                value={page.title}
                onChange={(event) => onChange({ ...page, title: event.target.value })}
                maxLength={120}
              />
            </Field>
            <Field
              id={`${uid}-intro`}
              className="cms-field"
              label={`${label} introduction`}
              counter={`${page.intro.length}/2000`}
              error={issueFor(issues, `${path}.intro`)}
            >
              <Textarea
                id={`${uid}-intro`}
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
                  <Button
                    variant="ghost"
                    className="cms-link-button cms-link-button--danger"
                    onClick={() =>
                      onChange({
                        ...page,
                        sections: page.sections.filter((_, sectionIndex) => sectionIndex !== index),
                      })
                    }
                  >
                    Remove
                  </Button>
                </div>
                <div className="cms-grid">
                  <Field
                    id={`${uid}-section-${index}-title`}
                    className="cms-field"
                    label="Section title"
                    required
                    error={issueFor(issues, `${path}.sections.${index}.title`)}
                  >
                    <TextInput
                      id={`${uid}-section-${index}-title`}
                      className="cms-input"
                      value={section.title}
                      onChange={(event) => updateSection(index, { title: event.target.value })}
                      maxLength={120}
                    />
                  </Field>
                  <Field
                    id={`${uid}-section-${index}-paragraphs`}
                    className="cms-field"
                    label="Paragraphs"
                    hint="Enter one paragraph per line."
                    error={issueFor(issues, `${path}.sections.${index}.paragraphs`)}
                  >
                    <Textarea
                      id={`${uid}-section-${index}-paragraphs`}
                      className="cms-input cms-textarea"
                      value={section.paragraphs.join("\n")}
                      onChange={(event) =>
                        updateSection(index, { paragraphs: splitParagraphs(event.target.value) })
                      }
                    />
                  </Field>
                  <Field
                    id={`${uid}-section-${index}-bullets`}
                    className="cms-field"
                    label="Bullet points"
                    hint="Optional. Enter one bullet per line."
                  >
                    <Textarea
                      id={`${uid}-section-${index}-bullets`}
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
          <Button
            variant="secondary"
            className="cms-btn cms-btn--secondary"
            onClick={() =>
              onChange({
                ...page,
                sections: [...page.sections, { title: "", paragraphs: [] }],
              })
            }
          >
            Add section
          </Button>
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
  const [heroSlideUploading, setHeroSlideUploading] = useState(false);
  const [heroSlideError, setHeroSlideError] = useState("");
  const router = useRouter();
  const { showToast } = useToast();
  const sectionTitle = getWebsiteSettingsPage(section)?.label ?? "settings";
  const dirty = useMemo(
    () => JSON.stringify(settings) !== JSON.stringify(savedSettings),
    [settings, savedSettings],
  );

  /** Validation message recorded for a settings path, bound to the control by Field. */
  function fieldError(path: string): string | undefined {
    return issueFor(issues, path);
  }

  const homepageTabs: Array<{ id: HomepageTab; label: string; detail: string }> = [
    { id: "hero", label: "Hero", detail: "Headline, slider and intervals" },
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

  function updateFooter<K extends keyof GymSettings["footer"]>(
    key: K,
    value: GymSettings["footer"][K],
  ) {
    updateSettings((current) => ({
      ...current,
      footer: { ...current.footer, [key]: value },
    }));
  }

  function updateFooterCta<K extends keyof GymSettings["footer"]["cta"]>(
    key: K,
    value: GymSettings["footer"]["cta"][K],
  ) {
    updateSettings((current) => ({
      ...current,
      footer: {
        ...current.footer,
        cta: { ...current.footer.cta, [key]: value },
      },
    }));
  }

  const heroSlideCount =
    (settings.hero.poster ? 1 : 0) + settings.hero.slides.length;

  function updateHeroSlide(index: number, asset: ImageAsset) {
    updateSettings((current) => ({
      ...current,
      hero: {
        ...current.hero,
        slides: current.hero.slides.map((slide, slideIndex) =>
          slideIndex === index ? asset : slide,
        ),
      },
    }));
  }

  function removeHeroSlide(index: number) {
    updateSettings((current) => ({
      ...current,
      hero: {
        ...current.hero,
        slides: current.hero.slides.filter((_, slideIndex) => slideIndex !== index),
      },
    }));
  }

  async function addHeroSlide(file: File | undefined) {
    if (!file) return;
    if (heroSlideCount >= MAX_HERO_SLIDES) {
      setHeroSlideError("The hero slider supports up to eight images.");
      return;
    }
    setHeroSlideUploading(true);
    setHeroSlideError("");
    try {
      const result = await uploadImageAsset(
        file,
        "website-hero",
        `hero.slides.${settings.hero.slides.length}.src`,
      );
      const width = result.width;
      const height = result.height;
      if (!width || !height) {
        throw new Error("The uploaded image dimensions could not be read.");
      }
      updateSettings((current) => {
        if ((current.hero.poster ? 1 : 0) + current.hero.slides.length >= MAX_HERO_SLIDES) {
          return current;
        }
        return {
          ...current,
          hero: {
            ...current.hero,
            slides: [
              ...current.hero.slides,
              {
                src: result.src,
                alt: "",
                width,
                height,
              },
            ],
          },
        };
      });
    } catch (error) {
      setHeroSlideError(
        error instanceof Error ? error.message : "The hero slide could not be uploaded.",
      );
    } finally {
      setHeroSlideUploading(false);
    }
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

  function updateGalleryLabel(index: number, label: string) {
    updateSettings((current) => ({
      ...current,
      gallery: current.gallery.map((item, itemIndex) =>
        itemIndex === index ? { ...item, label } : item,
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
      showToast({ title: "Settings saved", description: `${sectionTitle} saved successfully.`, variant: "success" });
      router.refresh();
    } catch (error) {
      setMode("error");
      const message = error instanceof Error ? error.message : "Website settings could not be saved.";
      setMessage(message);
      showToast({ title: "Settings could not be saved", description: message, variant: "error" });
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
        title="About LAMAR FITNESS"
        description="This copy is shared by the homepage About section and the dedicated About page."
        actions={
          <Link className="cms-text-link" href="/admin/settings/branding">
            Manage About imagery
          </Link>
        }
      >
        <div className="cms-grid">
          <Field
            id="homepage-about-title"
            className="cms-field"
            label="About section title"
            error={fieldError("about.title")}
          >
            <TextInput
              id="homepage-about-title"
              className="cms-input"
              value={settings.about.title}
              onChange={(event) => updateAbout("title", event.target.value)}
              maxLength={120}
            />
          </Field>
          <Field
            id="homepage-about-intro"
            className="cms-field"
            label="Short introduction"
            counter={`${settings.about.intro.length}/2000`}
            hint="Used as the lead paragraph on the About page."
            error={fieldError("about.intro")}
          >
            <Textarea
              id="homepage-about-intro"
              className="cms-input cms-textarea"
              value={settings.about.intro}
              onChange={(event) => updateAbout("intro", event.target.value)}
              maxLength={2000}
            />
          </Field>
        </div>
        <Field
          id="homepage-about-paragraphs"
          className="cms-field"
          label="About paragraphs"
          hint="Enter one paragraph per line. These paragraphs appear on both pages."
          counter={`${settings.about.paragraphs.length} paragraphs`}
          error={fieldError("about.paragraphs")}
        >
          <Textarea
            id="homepage-about-paragraphs"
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
              <Field
                id="hero-eyebrow"
                className="cms-field"
                label="Eyebrow"
                counter={`${settings.hero.eyebrow.length}/60`}
                error={fieldError("hero.eyebrow")}
              >
                <TextInput
                  id="hero-eyebrow"
                  className="cms-input"
                  value={settings.hero.eyebrow}
                  onChange={(event) => updateHero("eyebrow", event.target.value)}
                  maxLength={60}
                  placeholder="Built for strength"
                />
              </Field>
              <Field
                id="hero-headline"
                className="cms-field"
                label="Headline"
                counter={`${settings.hero.headline.length}/160`}
                error={fieldError("hero.headline")}
              >
                <TextInput
                  id="hero-headline"
                  className="cms-input"
                  value={settings.hero.headline}
                  onChange={(event) => updateHero("headline", event.target.value)}
                  maxLength={160}
                />
              </Field>
              <Field
                id="hero-primary-cta"
                className="cms-field"
                label="Primary call-to-action label"
                counter={`${settings.hero.primaryCta.length}/80`}
                error={fieldError("hero.primaryCta")}
              >
                <TextInput
                  id="hero-primary-cta"
                  className="cms-input"
                  value={settings.hero.primaryCta}
                  onChange={(event) => updateHero("primaryCta", event.target.value)}
                  maxLength={80}
                />
              </Field>
              <Field
                id="hero-secondary-cta"
                className="cms-field"
                label="Secondary call-to-action label"
                counter={`${settings.hero.secondaryCta.length}/80`}
                error={fieldError("hero.secondaryCta")}
              >
                <TextInput
                  id="hero-secondary-cta"
                  className="cms-input"
                  value={settings.hero.secondaryCta}
                  onChange={(event) => updateHero("secondaryCta", event.target.value)}
                  maxLength={80}
                />
              </Field>
            </div>
            <Field
              id="hero-subtext"
              className="cms-field"
              label="Hero description"
              counter={`${settings.hero.subtext.length}/2000`}
              hint="Keep this concise; it sits beneath the main headline."
              error={fieldError("hero.subtext")}
            >
              <Textarea
                id="hero-subtext"
                className="cms-input cms-textarea"
                value={settings.hero.subtext}
                onChange={(event) => updateHero("subtext", event.target.value)}
                maxLength={2000}
              />
            </Field>
          </SettingsCard>
          <SettingsCard
            eyebrow="Homepage media"
            title="Hero slider"
            description="The primary image and additional slides rotate automatically. Each image needs alt text before the settings can be saved."
          >
            <div className="cms-grid">
              <Field
                id="hero-rotation-seconds"
                className="cms-field"
                label="Auto-advance interval"
                hint="Seconds each slide stays on screen. Rotation pauses on hover, keyboard focus and reduced-motion settings."
                error={fieldError("hero.rotationSeconds")}
              >
                <TextInput
                  id="hero-rotation-seconds"
                  className="cms-input"
                  type="number"
                  min={3}
                  max={20}
                  value={settings.hero.rotationSeconds}
                  onChange={(event) =>
                    updateHero(
                      "rotationSeconds",
                      Math.min(20, Math.max(3, Number(event.target.value) || 6)),
                    )
                  }
                />
              </Field>
            </div>
            <ImageAssetEditor
              label="Primary hero image"
              description="The first slide visitors see."
              value={settings.hero.poster}
              onChange={(poster) => updateHero("poster", poster)}
              kind="wide"
              uploadPurpose="website-hero"
              path="hero.poster"
              issues={issues}
            />
            {settings.hero.slides.length ? (
              <div className="cms-card__body">
                {settings.hero.slides.map((slide, index) => (
                  <ImageAssetEditor
                    key={`${slide.src}-${index}`}
                    label={`Slider image ${index + 2}`}
                    description="Rotation slide"
                    value={slide}
                    onChange={(asset) => {
                      if (asset) updateHeroSlide(index, asset);
                      else removeHeroSlide(index);
                    }}
                    kind="wide"
                    uploadPurpose="website-hero"
                    path={`hero.slides.${index}`}
                    issues={issues}
                  />
                ))}
              </div>
            ) : null}
            {heroSlideCount < MAX_HERO_SLIDES ? (
              <label className={`cms-link-button${heroSlideUploading ? " is-busy" : ""}`} htmlFor="hero-slider-add">
                <input
                  id="hero-slider-add"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  hidden
                  disabled={heroSlideUploading}
                  aria-describedby={heroSlideError ? "hero-slider-error" : undefined}
                  aria-invalid={heroSlideError ? true : undefined}
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    event.target.value = "";
                    void addHeroSlide(file);
                  }}
                />
                {heroSlideUploading ? "Uploading slider image..." : "Add another slider image"}
              </label>
            ) : (
              <p className="cms-field__hint">The slider supports up to eight images.</p>
            )}
            {heroSlideError ? (
              <Feedback tone="error" id="hero-slider-error" className="cms-field__error" icon={false}>
                {heroSlideError}
              </Feedback>
            ) : null}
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
            <Button
              variant="secondary"
              className="cms-btn cms-btn--secondary"
              onClick={() =>
                updateSettings((current) => ({
                  ...current,
                  features: [...current.features, { title: "", description: "", icon: "dumbbell" }],
                }))
              }
            >
              Add feature
            </Button>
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
                  <Button
                    variant="ghost"
                    className="cms-link-button cms-link-button--danger"
                    onClick={() =>
                      updateSettings((current) => ({
                        ...current,
                        features: current.features.filter((_, featureIndex) => featureIndex !== index),
                      }))
                    }
                  >
                    Remove
                  </Button>
                </div>
                <div className="cms-grid">
                  <Field
                    id={`feature-${index}-title`}
                    className="cms-field"
                    label="Feature title"
                    required
                    error={fieldError(`features.${index}.title`)}
                  >
                    <TextInput
                      id={`feature-${index}-title`}
                      className="cms-input"
                      value={feature.title}
                      onChange={(event) => updateFeature(index, { title: event.target.value })}
                      maxLength={100}
                    />
                  </Field>
                  <Field
                    id={`feature-${index}-icon`}
                    className="cms-field"
                    label="Feature icon"
                    error={fieldError(`features.${index}.icon`)}
                  >
                    <Select
                      id={`feature-${index}-icon`}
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
                    </Select>
                  </Field>
                </div>
                <Field
                  id={`feature-${index}-description`}
                  className="cms-field"
                  label="Feature description"
                  error={fieldError(`features.${index}.description`)}
                >
                  <Textarea
                    id={`feature-${index}-description`}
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
            <Button
              variant="secondary"
              className="cms-btn cms-btn--secondary"
              onClick={() =>
                updateSettings((current) => ({
                  ...current,
                  gallery: [
                    ...current.gallery,
                    {
                      id: crypto.randomUUID(),
                      label: "",
                      image: { src: "", alt: "", width: 0, height: 0 },
                    },
                  ],
                }))
              }
            >
              Add image
            </Button>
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
                  <Button
                    variant="ghost"
                    className="cms-link-button cms-link-button--danger"
                    onClick={() =>
                      updateSettings((current) => ({
                        ...current,
                        gallery: current.gallery.filter((_, itemIndex) => itemIndex !== index),
                      }))
                    }
                  >
                    Remove image
                  </Button>
                </div>
                <Field
                  id={`gallery-${index}-label`}
                  className="cms-field"
                  label="Tile title"
                  hint="Shown over the image on the homepage gallery."
                  error={fieldError(`gallery.${index}.label`)}
                >
                  <TextInput
                    id={`gallery-${index}-label`}
                    className="cms-input"
                    value={item.label}
                    onChange={(event) => updateGalleryLabel(index, event.target.value)}
                    maxLength={80}
                  />
                </Field>
                <ImageAssetEditor
                  label={`Gallery image ${index + 1}`}
                  uploadPurpose="website-gallery"
                  value={item.image}
                  onChange={(image) => {
                    if (image) updateGalleryImage(index, image);
                  }}
                  kind="wide"
                  optional={false}
                  path={`gallery.${index}.image`}
                  issues={issues}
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
            <Button
              variant="secondary"
              className="cms-btn cms-btn--secondary"
              onClick={() =>
                updateSettings((current) => ({
                  ...current,
                  faqs: [...current.faqs, { question: "", answer: "" }],
                }))
              }
            >
              Add question
            </Button>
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
                  <Button
                    variant="ghost"
                    className="cms-link-button cms-link-button--danger"
                    onClick={() =>
                      updateSettings((current) => ({
                        ...current,
                        faqs: current.faqs.filter((_, faqIndex) => faqIndex !== index),
                      }))
                    }
                  >
                    Remove
                  </Button>
                </div>
                <Field
                  id={`faq-${index}-question`}
                  className="cms-field"
                  label="Question"
                  required
                  error={fieldError(`faqs.${index}.question`)}
                >
                  <TextInput
                    id={`faq-${index}-question`}
                    className="cms-input"
                    value={faq.question}
                    onChange={(event) => updateFaq(index, "question", event.target.value)}
                    maxLength={300}
                  />
                </Field>
                <Field
                  id={`faq-${index}-answer`}
                  className="cms-field"
                  label="Answer"
                  required
                  error={fieldError(`faqs.${index}.answer`)}
                >
                  <Textarea
                    id={`faq-${index}-answer`}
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
            <AlertIcon size="control" aria-hidden="true" />
            Add a WhatsApp number in <Link href="/admin/settings/contact">Contact information</Link> before saving.
          </p>
        ) : null}
        <div className="cms-grid">
          <Field
            id="lead-form-consent"
            className="cms-field"
            label="Consent wording"
            error={fieldError("leadForm.consent")}
          >
            <Textarea
              id="lead-form-consent"
              className="cms-input cms-textarea"
              value={settings.leadForm.consent ?? ""}
              onChange={(event) => updateLeadForm("consent", event.target.value)}
              maxLength={1000}
            />
          </Field>
          <Field
            id="lead-form-success-title"
            className="cms-field"
            label="Success heading"
            error={fieldError("leadForm.successTitle")}
          >
            <TextInput
              id="lead-form-success-title"
              className="cms-input"
              value={settings.leadForm.successTitle ?? ""}
              onChange={(event) => updateLeadForm("successTitle", event.target.value)}
              maxLength={120}
            />
          </Field>
          <Field
            id="lead-form-success-body"
            className="cms-field"
            label="Success message"
            error={fieldError("leadForm.successBody")}
          >
            <Textarea
              id="lead-form-success-body"
              className="cms-input cms-textarea"
              value={settings.leadForm.successBody ?? ""}
              onChange={(event) => updateLeadForm("successBody", event.target.value)}
              maxLength={1000}
            />
          </Field>
          <Field
            id="lead-form-already-body"
            className="cms-field"
            label="Already-submitted message"
            error={fieldError("leadForm.alreadyBody")}
          >
            <Textarea
              id="lead-form-already-body"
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
              description="These details identify LAMAR FITNESS across navigation, metadata and the public website."
            >
              <div className="cms-grid">
                <Field
                  id="brand-name"
                  className="cms-field"
                  label="Business / website name"
                  required
                  counter={`${settings.brand.name.length}/100`}
                  error={fieldError("brand.name")}
                >
                  <TextInput
                    id="brand-name"
                    className="cms-input"
                    value={settings.brand.name}
                    onChange={(event) => updateBrand("name", event.target.value)}
                    maxLength={100}
                    required
                  />
                </Field>
                <Field
                  id="brand-short-name"
                  className="cms-field"
                  label="Short brand name"
                  required
                  counter={`${settings.brand.shortName.length}/50`}
                  error={fieldError("brand.shortName")}
                >
                  <TextInput
                    id="brand-short-name"
                    className="cms-input"
                    value={settings.brand.shortName}
                    onChange={(event) => updateBrand("shortName", event.target.value)}
                    maxLength={50}
                    required
                  />
                </Field>
              </div>
              <Field
                id="brand-tagline"
                className="cms-field"
                label="Brand tagline"
                required
                counter={`${settings.brand.tagline.length}/160`}
                error={fieldError("brand.tagline")}
              >
                <TextInput
                  id="brand-tagline"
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
              <Field
                id="general-about-title"
                className="cms-field"
                label="About page title"
                counter={`${settings.about.title.length}/120`}
                error={fieldError("about.title")}
              >
                <TextInput
                  id="general-about-title"
                  className="cms-input"
                  value={settings.about.title}
                  onChange={(event) => updateAbout("title", event.target.value)}
                  maxLength={120}
                />
              </Field>
              <Field
                id="general-about-intro"
                className="cms-field"
                label="Short introduction"
                hint="A concise lead paragraph for the About page."
                counter={`${settings.about.intro.length}/2000`}
                error={fieldError("about.intro")}
              >
                <Textarea
                  id="general-about-intro"
                  className="cms-input cms-textarea"
                  value={settings.about.intro}
                  onChange={(event) => updateAbout("intro", event.target.value)}
                  maxLength={2000}
                />
              </Field>
              <Field
                id="general-about-paragraphs"
                className="cms-field"
                label="About paragraphs"
                hint="Enter one paragraph per line. Empty lines are ignored."
                counter={`${settings.about.paragraphs.length} paragraphs`}
                error={fieldError("about.paragraphs")}
              >
                <Textarea
                  id="general-about-paragraphs"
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
                  path="brand.logo"
                  issues={issues}
                />
                <FaviconEditor
                  value={settings.brand.favicon}
                  onChange={(value) => updateBrand("favicon", value)}
                  issues={issues}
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
                ] as const).map(([key, label]) => {
                  const hexId = `color-${key}`;
                  const colorError = fieldError(`colors.${key}`);
                  return (
                    <div className="cms-color" key={key}>
                      <TextInput
                        id={`${hexId}-picker`}
                        type="color"
                        className="cms-color__picker"
                        aria-label={label}
                        aria-describedby={colorError ? fieldIds(hexId).errorId : undefined}
                        aria-invalid={colorError ? true : undefined}
                        value={settings.colors[key]}
                        onChange={(event) => updateColor(key, event.target.value)}
                      />
                      <Field
                        id={hexId}
                        className="cms-field"
                        label={label}
                        hint="Six-digit hexadecimal colour."
                        error={colorError}
                      >
                        <TextInput
                          id={hexId}
                          className="cms-input cms-input--mono"
                          value={settings.colors[key]}
                          onChange={(event) => updateColor(key, event.target.value)}
                          maxLength={7}
                          pattern="^#[0-9A-Fa-f]{6}$"
                        />
                      </Field>
                    </div>
                  );
                })}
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
                  path="contact.backgroundImage"
                  issues={issues}
                />
                <ImageAssetEditor
                  label="About primary image"
                  description="The lead image beside the About page copy."
                  value={settings.about.image}
                  onChange={(image) => updateAbout("image", image)}
                  kind="wide"
                  uploadPurpose="website-about"
                  path="about.image"
                  issues={issues}
                />
                <ImageAssetEditor
                  label="About secondary image"
                  description="The supporting image shown after the About copy. Its configured width and height determine the rendered frame."
                  value={settings.about.secondaryImage ?? null}
                  onChange={updateAboutSecondaryImage}
                  kind="wide"
                  uploadPurpose="website-about"
                  path="about.secondaryImage"
                  issues={issues}
                />
              </div>
            </SettingsCard>
          </>
        );

      case "homepage": {
        const homepagePanel = renderHomepagePanel();
        return (
          <div className="cms-home-editor">
            <Tabs
              tabs={homepageTabs.map((tab) => ({
                id: tab.id,
                label: (
                  <>
                    <span>{tab.label}</span>
                    <small>{tab.detail}</small>
                  </>
                ),
                content: homepagePanel,
              }))}
              value={homepageTab}
              onChange={(id) => setHomepageTab(id as HomepageTab)}
              ariaLabel="Homepage content sections"
              idPrefix="cms-home"
              tabsClassName="cms-tabs"
              tabClassName="cms-tab"
              activeClassName="is-active"
              panelClassName="cms-home-panel"
            />
          </div>
        );
      }

      case "footer":
        return (
          <>
            <SettingsCard
              eyebrow="Site-wide banner"
              title="Footer call-to-action"
              description="The photo banner shown above the footer on every marketing page."
            >
              <div className="cms-grid">
                <Field
                  id="footer-cta-headline"
                  className="cms-field"
                  label="Headline"
                  counter={`${settings.footer.cta.headline.length}/160`}
                  error={fieldError("footer.cta.headline")}
                >
                  <TextInput
                    id="footer-cta-headline"
                    className="cms-input"
                    value={settings.footer.cta.headline}
                    onChange={(event) => updateFooterCta("headline", event.target.value)}
                    maxLength={160}
                    placeholder="Your Strongest Self Starts Here."
                  />
                </Field>
                <Field
                  id="footer-cta-label"
                  className="cms-field"
                  label="Button label"
                  counter={`${settings.footer.cta.ctaLabel.length}/80`}
                  error={fieldError("footer.cta.ctaLabel")}
                >
                  <TextInput
                    id="footer-cta-label"
                    className="cms-input"
                    value={settings.footer.cta.ctaLabel}
                    onChange={(event) => updateFooterCta("ctaLabel", event.target.value)}
                    maxLength={80}
                    placeholder="Join now"
                  />
                </Field>
                <Field
                  id="footer-cta-href"
                  className="cms-field"
                  label="Button destination"
                  hint="A local path on this website, for example /join or /contact."
                  error={fieldError("footer.cta.ctaHref")}
                >
                  <TextInput
                    id="footer-cta-href"
                    className="cms-input"
                    value={settings.footer.cta.ctaHref}
                    onChange={(event) => updateFooterCta("ctaHref", event.target.value)}
                    maxLength={200}
                    placeholder="/join"
                  />
                </Field>
              </div>
              <Field
                id="footer-cta-subtext"
                className="cms-field"
                label="Banner description"
                counter={`${settings.footer.cta.subtext.length}/1000`}
                hint="One or two sentences shown beneath the banner headline."
                error={fieldError("footer.cta.subtext")}
              >
                <Textarea
                  id="footer-cta-subtext"
                  className="cms-input cms-textarea cms-textarea--short"
                  value={settings.footer.cta.subtext}
                  onChange={(event) => updateFooterCta("subtext", event.target.value)}
                  maxLength={1000}
                />
              </Field>
              <ImageAssetEditor
                label="Banner image"
                description="Full-width photo behind the footer call-to-action."
                value={settings.footer.cta.image}
                onChange={(image) => updateFooterCta("image", image)}
                kind="wide"
                uploadPurpose="website-hero"
                path="footer.cta.image"
                issues={issues}
              />
            </SettingsCard>

            <SettingsCard
              eyebrow="Footer panel"
              title="Footer introduction"
              description="The statement and supporting copy shown beside the newsletter form."
            >
              <Field
                id="footer-statement"
                className="cms-field"
                label="Footer statement"
                counter={`${settings.footer.statement.length}/200`}
                hint="Short, bold line shown at the top of the footer."
                error={fieldError("footer.statement")}
              >
                <Textarea
                  id="footer-statement"
                  className="cms-input cms-textarea cms-textarea--short"
                  value={settings.footer.statement}
                  onChange={(event) => updateFooter("statement", event.target.value)}
                  maxLength={200}
                  placeholder="Build Your Strength. Elevate Your Performance."
                />
              </Field>
              <Field
                id="footer-blurb"
                className="cms-field"
                label="Footer description"
                counter={`${settings.footer.blurb.length}/500`}
                error={fieldError("footer.blurb")}
              >
                <Textarea
                  id="footer-blurb"
                  className="cms-input cms-textarea cms-textarea--short"
                  value={settings.footer.blurb}
                  onChange={(event) => updateFooter("blurb", event.target.value)}
                  maxLength={500}
                />
              </Field>
              <p className="cms-field__hint">
                Contact details come from Contact information, and social icons come from Social
                media.
              </p>
            </SettingsCard>
          </>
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
                <Field
                  id="contact-phone"
                  className="cms-field"
                  label="Phone number"
                  error={fieldError("contact.phone")}
                >
                  <TextInput
                    id="contact-phone"
                    className="cms-input"
                    type="tel"
                    value={settings.contact.phone}
                    onChange={(event) => updateContact("phone", event.target.value)}
                    maxLength={50}
                  />
                </Field>
                <Field
                  id="contact-email"
                  className="cms-field"
                  label="Business email"
                  error={fieldError("contact.email")}
                >
                  <TextInput
                    id="contact-email"
                    className="cms-input"
                    type="email"
                    value={settings.contact.email}
                    onChange={(event) => updateContact("email", event.target.value)}
                  />
                </Field>
                <Field
                  id="contact-whatsapp-number"
                  className="cms-field"
                  label="WhatsApp number"
                  hint="Digits only, including the country code."
                  error={fieldError("contact.whatsappNumber")}
                >
                  <TextInput
                    id="contact-whatsapp-number"
                    className="cms-input"
                    type="tel"
                    inputMode="numeric"
                    pattern="[0-9]{8,15}"
                    value={settings.contact.whatsappNumber}
                    onChange={(event) => updateContact("whatsappNumber", event.target.value)}
                    maxLength={15}
                  />
                </Field>
                <Field
                  id="contact-maps-url"
                  className="cms-field"
                  label="Map link"
                  hint="A complete HTTP or HTTPS map URL."
                  error={fieldError("contact.mapsUrl")}
                >
                  <TextInput
                    id="contact-maps-url"
                    className="cms-input"
                    type="url"
                    value={settings.contact.mapsUrl}
                    onChange={(event) => updateContact("mapsUrl", event.target.value)}
                  />
                </Field>
              </div>
              <Field
                id="contact-address"
                className="cms-field"
                label="Business address"
                error={fieldError("contact.address")}
              >
                <Textarea
                  id="contact-address"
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
                <Button
                  variant="secondary"
                  className="cms-btn cms-btn--secondary"
                  onClick={() =>
                    updateSettings((current) => ({
                      ...current,
                      hours: [...current.hours, { day: "", opens: "", closes: "" }],
                    }))
                  }
                >
                  Add hours
                </Button>
              }
            >
              {settings.hours.length === 0 ? (
                <p className="cms-empty">No opening hours are configured.</p>
              ) : null}
              <div className="cms-collection">
                {settings.hours.map((hour, index) => (
                  <article className="cms-collection-item cms-collection-item--hours" key={`hour-${index}`}>
                    <div className="cms-hour-row">
                      <Field
                        id={`hour-${index}-day`}
                        className="cms-field"
                        label="Day"
                        error={fieldError(`hours.${index}.day`)}
                      >
                        <TextInput
                          id={`hour-${index}-day`}
                          className="cms-input"
                          value={hour.day}
                          onChange={(event) => updateHour(index, "day", event.target.value)}
                          maxLength={40}
                          placeholder="Monday"
                        />
                      </Field>
                      <Field
                        id={`hour-${index}-opens`}
                        className="cms-field"
                        label="Opens"
                        error={fieldError(`hours.${index}.opens`)}
                      >
                        <TextInput
                          id={`hour-${index}-opens`}
                          className="cms-input"
                          type="time"
                          value={hour.opens}
                          onChange={(event) => updateHour(index, "opens", event.target.value)}
                        />
                      </Field>
                      <Field
                        id={`hour-${index}-closes`}
                        className="cms-field"
                        label="Closes"
                        error={fieldError(`hours.${index}.closes`)}
                      >
                        <TextInput
                          id={`hour-${index}-closes`}
                          className="cms-input"
                          type="time"
                          value={hour.closes}
                          onChange={(event) => updateHour(index, "closes", event.target.value)}
                        />
                      </Field>
                      <Button
                        variant="ghost"
                        className="cms-link-button cms-link-button--danger cms-hour-row__remove"
                        onClick={() =>
                          updateSettings((current) => ({
                            ...current,
                            hours: current.hours.filter((_, hourIndex) => hourIndex !== index),
                          }))
                        }
                      >
                        Remove
                      </Button>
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
              <Button
                variant="secondary"
                className="cms-btn cms-btn--secondary"
                onClick={() =>
                  updateSettings((current) => ({
                    ...current,
                    socials: [...current.socials, { label: "", href: "" }],
                  }))
                }
              >
                Add social link
              </Button>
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
                    <Button
                      variant="ghost"
                      className="cms-link-button cms-link-button--danger"
                      onClick={() =>
                        updateSettings((current) => ({
                          ...current,
                          socials: current.socials.filter((_, socialIndex) => socialIndex !== index),
                        }))
                      }
                    >
                      Remove
                    </Button>
                  </div>
                  <div className="cms-grid">
                    <Field
                      id={`social-${index}-label`}
                      className="cms-field"
                      label="Link label"
                      required
                      error={fieldError(`socials.${index}.label`)}
                    >
                      <TextInput
                        id={`social-${index}-label`}
                        className="cms-input"
                        value={social.label}
                        onChange={(event) => updateSocial(index, "label", event.target.value)}
                        maxLength={40}
                        placeholder="Instagram"
                      />
                    </Field>
                    <Field
                      id={`social-${index}-href`}
                      className="cms-field"
                      label="Profile URL"
                      required
                      error={fieldError(`socials.${index}.href`)}
                    >
                      <TextInput
                        id={`social-${index}-href`}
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
                <Field
                  id="seo-title"
                  className="cms-field"
                  label="Website title"
                  required
                  counter={`${settings.seo.title.length}/120`}
                  error={fieldError("seo.title")}
                >
                  <TextInput
                    id="seo-title"
                    className="cms-input"
                    value={settings.seo.title}
                    onChange={(event) => updateSeo("title", event.target.value)}
                    maxLength={120}
                    required
                  />
                </Field>
                <Field
                  id="seo-description"
                  className="cms-field"
                  label="Meta description"
                  required
                  counter={`${settings.seo.description.length}/400`}
                  error={fieldError("seo.description")}
                >
                  <Textarea
                    id="seo-description"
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
                  path="seo.ogImage"
                  issues={issues}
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
              <Button
                variant="secondary"
                className="cms-btn cms-btn--secondary"
                onClick={() =>
                  updateSettings((current) => ({
                    ...current,
                    navigation: [...current.navigation, { label: "", href: "/" }],
                  }))
                }
              >
                Add navigation link
              </Button>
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
                    <Field
                      id={`navigation-${index}-label`}
                      className="cms-field"
                      label="Link label"
                      required
                      error={fieldError(`navigation.${index}.label`)}
                    >
                      <TextInput
                        id={`navigation-${index}-label`}
                        className="cms-input"
                        value={item.label}
                        onChange={(event) => updateNavigation(index, "label", event.target.value)}
                        maxLength={50}
                      />
                    </Field>
                    <Field
                      id={`navigation-${index}-href`}
                      className="cms-field"
                      label="Local destination"
                      required
                      hint="Must begin with /."
                      error={fieldError(`navigation.${index}.href`)}
                    >
                      <TextInput
                        id={`navigation-${index}-href`}
                        className="cms-input cms-input--mono"
                        value={item.href}
                        onChange={(event) => updateNavigation(index, "href", event.target.value)}
                        maxLength={200}
                      />
                    </Field>
                  </div>
                  <div className="cms-nav-item__actions">
                    <Button
                      variant="ghost"
                      className="cms-icon-button"
                      aria-label={`Move ${item.label || "link"} up`}
                      disabled={index === 0}
                      onClick={() => moveNavigation(index, -1)}
                    >
                      <ChevronUpIcon size="micro" />
                    </Button>
                    <Button
                      variant="ghost"
                      className="cms-icon-button"
                      aria-label={`Move ${item.label || "link"} down`}
                      disabled={index === settings.navigation.length - 1}
                      onClick={() => moveNavigation(index, 1)}
                    >
                      <ChevronDownIcon size="micro" />
                    </Button>
                    <Button
                      variant="ghost"
                      className="cms-link-button cms-link-button--danger"
                      onClick={() =>
                        updateSettings((current) => ({
                          ...current,
                          navigation: current.navigation.filter((_, itemIndex) => itemIndex !== index),
                        }))
                      }
                    >
                      Remove
                    </Button>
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
                path="legal.privacy"
                issues={issues}
              />
              <LegalPageEditor
                label="Terms of service"
                value={settings.legal.terms}
                onChange={(terms) => updateLegal("terms", terms)}
                path="legal.terms"
                issues={issues}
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
            <SpinnerIcon size="control" aria-hidden="true" />
          ) : mode === "success" ? (
            <CheckCircleIcon size="control" aria-hidden="true" />
          ) : mode === "error" ? (
            <AlertIcon size="control" aria-hidden="true" />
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
              <Button variant="ghost" className="cms-btn cms-btn--ghost" onClick={discardChanges}>
                Discard
              </Button>
            ) : null}
            <Button
              variant="primary"
              className="cms-btn cms-btn--primary"
              type="submit"
              disabled={mode === "saving" || !dirty}
              aria-busy={mode === "saving" ? true : undefined}
            >
              {mode === "saving" ? "Saving…" : `Save ${sectionTitle.toLowerCase()}`}
            </Button>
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
