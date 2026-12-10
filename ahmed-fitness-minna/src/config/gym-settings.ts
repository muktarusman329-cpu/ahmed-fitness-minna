import { z } from "zod";
import {
  featureIconNames,
  gymConfigSchema,
  imageAssetSchema,
  type GymConfig,
} from "@/config/schema";
import { isPublicImageReference } from "@/config/storage";

const publicImagePath = z
  .string()
  .trim()
  .max(1000)
  .refine(
    isPublicImageReference,
    "Use a local public path or an approved Cloudinary image URL.",
  );

const localImageAssetSchema = imageAssetSchema.extend({ src: publicImagePath });
const optionalLocalImageSchema = localImageAssetSchema.nullable();
const webUrl = z
  .string()
  .trim()
  .url()
  .refine((value) => /^https?:\/\//i.test(value), "Use an HTTP or HTTPS URL.");

const legalPageSchema = z.object({
  title: z.string().trim().min(1).max(120),
  intro: z.string().trim().min(1).max(2000),
  sections: z
    .array(
      z.object({
        title: z.string().trim().min(1).max(120),
        paragraphs: z.array(z.string().trim().min(1).max(4000)).min(1).max(20),
        bullets: z.array(z.string().trim().min(1).max(500)).max(30).optional(),
      }),
    )
    .min(1)
    .max(30),
});

export const gymSettingsSchema = z
  .object({
    brand: z.object({
      name: z.string().trim().min(1).max(100),
      shortName: z.string().trim().min(1).max(50),
      tagline: z.string().trim().min(1).max(160),
      logo: optionalLocalImageSchema,
      logoOnLight: optionalLocalImageSchema.optional(),
      favicon: publicImagePath,
    }),
    colors: z.object({
      primary: z.string().regex(/^#[0-9a-fA-F]{6}$/),
      accent: z.string().regex(/^#[0-9a-fA-F]{6}$/),
    }),
    contact: z.object({
      phone: z.string().trim().max(50),
      whatsappNumber: z.string().trim().regex(/^\d{8,15}$/).or(z.literal("")),
      email: z.string().trim().email().or(z.literal("")),
      address: z.string().trim().max(500),
      mapsUrl: webUrl.or(z.literal("")),
      backgroundImage: localImageAssetSchema.optional(),
    }),
    hours: z.array(
      z.object({
        day: z.string().trim().min(1).max(40),
        opens: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
        closes: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
      }),
    ).max(14),
    socials: z.array(
      z.object({
        label: z.string().trim().min(1).max(40),
        href: webUrl,
      }),
    ).max(12),
    navigation: z.array(
      z.object({
        label: z.string().trim().min(1).max(50),
        href: z.string().trim().regex(/^\/(?!\/)/).max(200),
      }),
    ).max(20),
    hero: z.object({
      eyebrow: z.string().trim().max(60).default(""),
      headline: z.string().trim().max(160),
      subtext: z.string().trim().max(2000),
      primaryCta: z.string().trim().max(80),
      secondaryCta: z.string().trim().max(80),
      poster: optionalLocalImageSchema,
      slides: z.array(localImageAssetSchema).max(8).default([]),
      rotationSeconds: z.number().int().min(3).max(20).default(6),
    }),
    footer: z
      .object({
        statement: z.string().trim().max(200).default(""),
        blurb: z.string().trim().max(500).default(""),
        cta: z.object({
          image: optionalLocalImageSchema.default(null),
          headline: z.string().trim().max(160).default(""),
          subtext: z.string().trim().max(1000).default(""),
          ctaLabel: z.string().trim().max(80).default(""),
          ctaHref: z.string().trim().regex(/^\/(?!\/)/).max(200).default("/join"),
        }),
      })
      .default({
        statement: "",
        blurb: "",
        cta: { image: null, headline: "", subtext: "", ctaLabel: "", ctaHref: "/join" },
      }),
    features: z.array(
      z.object({
        title: z.string().trim().min(1).max(100),
        description: z.string().trim().min(1).max(1000),
        icon: z.enum(featureIconNames),
      }),
    ).max(12),
    about: z.object({
      title: z.string().trim().max(120),
      intro: z.string().trim().max(2000),
      paragraphs: z.array(z.string().trim().min(1).max(4000)).max(20),
      image: optionalLocalImageSchema,
      secondaryImage: localImageAssetSchema.optional(),
    }),
    faqs: z.array(
      z.object({
        question: z.string().trim().min(1).max(300),
        answer: z.string().trim().min(1).max(2000),
        category: z.string().trim().max(60).optional(),
      }),
    ).max(30),
    gallery: z.array(
      z.object({
        id: z.string().trim().min(1).max(120),
        label: z.string().trim().max(80).default(""),
        image: localImageAssetSchema,
      }),
    ).max(100),
    leadForm: z.object({
      enabled: z.boolean(),
      redirectToWhatsApp: z.boolean(),
      consent: z.string().trim().max(1000).optional(),
      successTitle: z.string().trim().max(120).optional(),
      successBody: z.string().trim().max(1000).optional(),
      alreadyBody: z.string().trim().max(1000).optional(),
    }),
    legal: z.object({
      privacy: legalPageSchema.optional(),
      terms: legalPageSchema.optional(),
    }),
    seo: z.object({
      title: z.string().trim().min(1).max(120),
      description: z.string().trim().min(1).max(400),
      ogImage: optionalLocalImageSchema,
    }),
  })
  .superRefine((settings, ctx) => {
    if (settings.leadForm.redirectToWhatsApp && !settings.contact.whatsappNumber) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["leadForm", "redirectToWhatsApp"],
        message: "Add a WhatsApp number before enabling WhatsApp redirects.",
      });
    }
  });

export type GymSettings = z.infer<typeof gymSettingsSchema>;

export function settingsFromConfig(config: GymConfig): GymSettings {
  return gymSettingsSchema.parse({
    brand: config.brand,
    colors: config.colors,
    contact: config.contact,
    hours: config.hours,
    socials: config.socials,
    navigation: config.navigation,
    hero: config.hero,
    footer: config.footer,
    features: config.features,
    about: config.about,
    faqs: config.faqs,
    gallery: config.gallery,
    leadForm: config.leadForm,
    legal: config.legal,
    seo: config.seo,
  });
}

export function applyGymSettings(config: GymConfig, settings: GymSettings): GymConfig {
  return gymConfigSchema.parse({
    ...config,
    brand: settings.brand,
    colors: settings.colors,
    contact: settings.contact,
    hours: settings.hours,
    socials: settings.socials,
    navigation: settings.navigation,
    hero: settings.hero,
    footer: settings.footer,
    features: settings.features,
    about: settings.about,
    faqs: settings.faqs,
    gallery: settings.gallery,
    leadForm: settings.leadForm,
    legal: settings.legal,
    seo: settings.seo,
  });
}
