import { describe, expect, it } from "vitest";
import { rawConfig } from "../../gym.config";
import { gymConfigSchema } from "@/config/schema";
import { createTheme } from "@/config/theme";
import type { SiteContent } from "@/server/content";
import { buildGymJsonLd } from "./jsonld";

const config = gymConfigSchema.parse(rawConfig);
const content: SiteContent = {
  ...config,
  contact: {
    ...config.contact,
    phone: "+2348012345678",
    email: "test@example.test",
    address: "Test address",
    mapsUrl: "https://maps.example.test",
  },
  hours: [{ day: "Monday to Friday", opens: "06:00", closes: "22:00" }],
  plans: [
    {
      slug: "test-plan",
      name: "Test plan",
      priceNaira: 100,
      billingPeriod: "Test period",
      features: ["Test feature"],
      highlighted: false,
      plateCount: 2,
      plateTone: "primary",
    },
  ],
  theme: createTheme(config.colors),
  siteUrl: "https://site.example.test",
};

describe("buildGymJsonLd", () => {
  const publishedPlans = [
    { name: "Test plan", priceNaira: 100, benefits: ["Test feature"] },
  ];

  it("describes only business details explicitly provided in content", () => {
    const json = buildGymJsonLd(content, publishedPlans);

    expect(json["@type"]).toBe("ExerciseGym");
    expect(json["@id"]).toBe("https://site.example.test/#gym");
    expect(json.name).toBe(config.brand.name);
    expect(json.telephone).toBe(content.contact.phone);
    expect(json.email).toBe(content.contact.email);
    expect(json.address).toMatchObject({
      "@type": "PostalAddress",
      streetAddress: content.contact.address,
    });
    expect(json.sameAs).toEqual([]);
    expect(json.openingHoursSpecification).toHaveLength(1);
    expect(json.openingHoursSpecification?.[0]).toMatchObject({
      "@type": "OpeningHoursSpecification",
      dayOfWeek: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"],
      opens: "06:00",
      closes: "22:00",
    });
  });

  it("emits one NGN offer per published plan", () => {
    const json = buildGymJsonLd(content, publishedPlans);
    const offers = json.makesOffer ?? [];

    expect(offers).toHaveLength(1);
    expect(offers[0]).toMatchObject({
      "@type": "Offer",
      name: "Test plan",
      price: 100,
      priceCurrency: "NGN",
      url: "https://site.example.test/pricing",
    });
  });

  it("omits unconfigured optional fields without inventing a site URL", () => {
    const json = buildGymJsonLd({
      ...content,
      siteUrl: null,
      socials: [],
      plans: [],
      hours: [],
      contact: { ...content.contact, phone: "", email: "", mapsUrl: "", address: "" },
      brand: { ...content.brand, logo: null },
    }, []);

    expect(json["@id"]).toBeUndefined();
    expect(json.url).toBeUndefined();
    expect(json.sameAs).toEqual([]);
    expect(json.makesOffer).toBeUndefined();
    expect(json.openingHoursSpecification).toBeUndefined();
    expect(json.telephone).toBeUndefined();
    expect(json.email).toBeUndefined();
    expect(json.address).toBeUndefined();
    expect(json.hasMap).toBeUndefined();
    expect(json.logo).toBeUndefined();
  });
});
