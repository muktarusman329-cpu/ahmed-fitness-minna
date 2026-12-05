import { describe, expect, it } from "vitest";
import { applyGymSettings, gymSettingsSchema, settingsFromConfig } from "@/config/gym-settings";
import { gymConfigSchema } from "@/config/schema";
import { rawConfig } from "../../gym.config";

describe("persistent gym settings", () => {
  const baseConfig = gymConfigSchema.parse(rawConfig);
  const settings = settingsFromConfig(baseConfig);

  it("uses the confirmed config as the initial settings without inventing content", () => {
    expect(settings.brand.name).toBe("AHMED FITNESS");
    expect(settings.contact.phone).toBe("");
    expect("plans" in settings).toBe(false);
    expect(settings.gallery).toEqual([]);
  });

  it("accepts local paths and approved Cloudinary URLs for assigned images", () => {
    const cloudinaryPath = gymSettingsSchema.safeParse({
      ...settings,
      hero: {
        ...settings.hero,
        poster: {
          src: "https://res.cloudinary.com/ahmed-fitness/image/upload/ahmed-fitness/website/hero/abc.webp",
          alt: "Approved image",
          width: 1200,
          height: 800,
        },
      },
    });
    const externalPath = gymSettingsSchema.safeParse({
      ...settings,
      hero: {
        ...settings.hero,
        poster: {
          src: "https://images.example.test/gym.jpg",
          alt: "Approved image",
          width: 1200,
          height: 800,
        },
      },
    });
    const traversalPath = gymSettingsSchema.safeParse({
      ...settings,
      hero: {
        ...settings.hero,
        poster: {
          src: "/images/%2e%2e%2fprivate.jpg",
          alt: "Approved image",
          width: 1200,
          height: 800,
        },
      },
    });

    expect(cloudinaryPath.success).toBe(true);
    expect(externalPath.success).toBe(false);
    expect(traversalPath.success).toBe(false);
  });

  it("preserves plan and program data outside the Phase 1 settings editor", () => {
    const configWithPlan = gymConfigSchema.parse({
      ...rawConfig,
      plans: [
        {
          slug: "member-plan",
          name: "Member plan",
          priceNaira: 1000,
          billingPeriod: "month",
          features: ["Access"],
          highlighted: false,
          plateCount: 1,
          plateTone: "primary",
        },
      ],
    });

    const updated = applyGymSettings(configWithPlan, settings);
    expect(updated.plans).toEqual(configWithPlan.plans);
  });
});
