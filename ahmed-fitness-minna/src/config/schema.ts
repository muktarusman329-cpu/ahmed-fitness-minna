import { z } from "zod";
import { dayNames } from "./days";

export const imageAssetSchema = z.object({
  src: z.string().min(1, "Image src is required."),
  alt: z.string().min(1, "Every image needs alt text."),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
});

export type ImageAsset = z.infer<typeof imageAssetSchema>;

export const levelNames = ["Beginner", "Intermediate", "Advanced", "All levels"] as const;

export const featureIconNames = [
  "dumbbell",
  "users",
  "heart-pulse",
  "shield-check",
  "clock",
  "map-pin",
  "sparkles",
] as const;

const slug = z
  .string()
  .trim()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use lowercase letters, numbers and hyphens.");
const hexColor = z
  .string()
  .regex(/^#[0-9a-fA-F]{6}$/, "Use a six-digit hex colour such as #E02020.");
const clockTime = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use 24-hour time such as 18:30.");

export const plateTones = ["primary", "accent", "lavender"] as const;

const planSchema = z.object({
  slug,
  name: z.string().trim().min(1),
  priceNaira: z.number().int().nonnegative(),
  billingPeriod: z.string().trim().min(1),
  features: z.array(z.string().trim().min(1)).min(1),
  highlighted: z.boolean().default(false),
  plateCount: z.number().int().min(1).max(6),
  plateTone: z.enum(plateTones).default("primary"),
});

export const programSchema = z.object({
  slug,
  title: z.string().trim().min(1),
  description: z.string().trim().min(1),
  level: z.enum(levelNames),
  durationMinutes: z.number().int().positive().max(240),
  image: imageAssetSchema,
  womenOnly: z.boolean().default(false),
});

export const scheduleSchema = z.object({
  id: z.string().trim().min(1),
  programSlug: slug,
  day: z.enum(dayNames),
  startTime: clockTime,
  durationMinutes: z.number().int().positive().max(240),
  trainerSlug: slug,
  womenOnly: z.boolean().default(false),
  notes: z.string().trim().default(""),
});

export const trainerSchema = z.object({
  slug,
  name: z.string().trim().min(1),
  role: z.string().trim().min(1),
  bio: z.string().trim().min(1),
  photo: imageAssetSchema,
  specialties: z.array(z.string().trim().min(1)).min(1),
});

const testimonialSchema = z.object({
  name: z.string().trim().min(1),
  quote: z.string().trim().min(1),
  detail: z.string().trim().min(1),
  photo: imageAssetSchema.optional(),
});

const galleryItemSchema = z.object({
  id: z.string().trim().min(1),
  label: z.string().trim().max(80).default(""),
  image: imageAssetSchema,
});

const faqSchema = z.object({
  question: z.string().trim().min(1),
  answer: z.string().trim().min(1),
  category: z.string().trim().optional(),
});

const featureSchema = z.object({
  title: z.string().trim().min(1),
  description: z.string().trim().min(1),
  icon: z.enum(featureIconNames),
});

const hourSchema = z.object({
  day: z.string().trim().min(1),
  opens: clockTime,
  closes: clockTime,
});

const legalSchema = z.object({
  title: z.string().trim().min(1),
  intro: z.string().trim().min(1),
  sections: z
    .array(
      z.object({
        title: z.string().trim().min(1),
        paragraphs: z.array(z.string().trim().min(1)).min(1),
        bullets: z.array(z.string().trim().min(1)).optional(),
      }),
    )
    .min(1),
});

export const gymConfigSchema = z
  .object({
    brand: z.object({
      name: z.string().trim().min(1),
      shortName: z.string().trim().min(1),
      tagline: z.string().trim().min(1),
      logo: imageAssetSchema.nullable(),
      logoOnLight: imageAssetSchema.nullable().default(null),
      favicon: z.string().trim().min(1),
    }),
    colors: z.object({
      primary: hexColor,
      accent: hexColor,
    }),
    contact: z.object({
      phone: z.string().trim().default(""),
      whatsappNumber: z
        .string()
        .trim()
        .regex(/^\d{8,15}$/, "Use digits only, including the country code.")
        .or(z.literal("")),
      email: z.string().trim().email().or(z.literal("")),
      address: z.string().trim().default(""),
      mapsUrl: z.string().trim().url().or(z.literal("")),
      backgroundImage: imageAssetSchema.optional(),
    }),
    hours: z.array(hourSchema),
    socials: z.array(
      z.object({
        label: z.string().trim().min(1),
        href: z.string().trim().url(),
      }),
    ),
    navigation: z.array(
      z.object({
        label: z.string().trim().min(1),
        href: z.string().trim().startsWith("/"),
      }),
    ),
    hero: z.object({
      eyebrow: z.string().trim().default(""),
      headline: z.string().trim().default(""),
      subtext: z.string().trim().default(""),
      primaryCta: z.string().trim().default(""),
      secondaryCta: z.string().trim().default(""),
      poster: imageAssetSchema.nullable().default(null),
      slides: z.array(imageAssetSchema).max(8).default([]),
      rotationSeconds: z.number().int().min(3).max(20).default(6),
    }),
    footer: z.object({
      statement: z.string().trim().default(""),
      blurb: z.string().trim().default(""),
      cta: z.object({
        image: imageAssetSchema.nullable().default(null),
        headline: z.string().trim().default(""),
        subtext: z.string().trim().default(""),
        ctaLabel: z.string().trim().default(""),
        ctaHref: z.string().trim().startsWith("/").default("/join"),
      }),
    }),
    features: z.array(featureSchema),
    plans: z.array(planSchema),
    programs: z.array(programSchema),
    schedule: z.array(scheduleSchema),
    trainers: z.array(trainerSchema),
    testimonials: z.array(testimonialSchema),
    gallery: z.array(galleryItemSchema),
    faqs: z.array(faqSchema),
    about: z.object({
      title: z.string().trim().default(""),
      intro: z.string().trim().default(""),
      paragraphs: z.array(z.string().trim().min(1)).default([]),
      image: imageAssetSchema.nullable().default(null),
      secondaryImage: imageAssetSchema.optional(),
    }),
    leadForm: z.object({
      enabled: z.boolean().default(false),
      redirectToWhatsApp: z.boolean(),
      consent: z.string().trim().optional(),
      successTitle: z.string().trim().optional(),
      successBody: z.string().trim().optional(),
      alreadyBody: z.string().trim().optional(),
    }),
    legal: z.object({
      privacy: legalSchema.optional(),
      terms: legalSchema.optional(),
    }),
    seo: z.object({
      title: z.string().trim().min(1),
      description: z.string().trim().min(1),
      ogImage: imageAssetSchema.nullable().default(null),
    }),
  })
  .superRefine((config, ctx) => {
    const checkUnique = (items: { slug: string }[], label: string) => {
      const seen = new Set<string>();
      for (const item of items) {
        if (seen.has(item.slug)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: [label],
            message: `Duplicate slug "${item.slug}".`,
          });
        }
        seen.add(item.slug);
      }
    };

    checkUnique(config.plans, "plans");
    checkUnique(config.programs, "programs");
    checkUnique(config.trainers, "trainers");

    const programSlugs = new Set(config.programs.map((program) => program.slug));
    const trainerSlugs = new Set(config.trainers.map((trainer) => trainer.slug));
    const scheduleIds = new Set<string>();

    config.schedule.forEach((slot, index) => {
      if (scheduleIds.has(slot.id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["schedule", index, "id"],
          message: `Duplicate schedule id "${slot.id}".`,
        });
      }
      scheduleIds.add(slot.id);
      if (!programSlugs.has(slot.programSlug)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["schedule", index, "programSlug"],
          message: `Unknown program "${slot.programSlug}".`,
        });
      }
      if (!trainerSlugs.has(slot.trainerSlug)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["schedule", index, "trainerSlug"],
          message: `Unknown trainer "${slot.trainerSlug}".`,
        });
      }
    });

    const galleryIds = new Set<string>();
    config.gallery.forEach((item, index) => {
      if (galleryIds.has(item.id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["gallery", index, "id"],
          message: `Duplicate gallery id "${item.id}".`,
        });
      }
      galleryIds.add(item.id);
    });

    if (
      config.leadForm.enabled &&
      (!config.leadForm.consent ||
        !config.leadForm.successTitle ||
        !config.leadForm.successBody ||
        !config.leadForm.alreadyBody ||
        !config.legal.privacy)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["leadForm", "enabled"],
        message: "Enabled enquiry forms require consent, confirmation copy and a privacy notice.",
      });
    }

    if (config.leadForm.redirectToWhatsApp && !config.contact.whatsappNumber) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["leadForm", "redirectToWhatsApp"],
        message: "WhatsApp redirects require a configured WhatsApp number.",
      });
    }
  });

export type GymConfig = z.infer<typeof gymConfigSchema>;
export type Plan = z.infer<typeof planSchema>;
export type Program = z.infer<typeof programSchema>;
export type ScheduleSlot = z.infer<typeof scheduleSchema>;
export type Trainer = z.infer<typeof trainerSchema>;
export type Testimonial = z.infer<typeof testimonialSchema>;
export type GalleryItem = z.infer<typeof galleryItemSchema>;
export type Feature = z.infer<typeof featureSchema>;
export type LegalPage = z.infer<typeof legalSchema>;
export type FeatureIconName = (typeof featureIconNames)[number];
