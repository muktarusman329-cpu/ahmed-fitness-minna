import { beforeEach, describe, expect, it } from "vitest";
import { rawConfig } from "../../gym.active.config";
import { gymConfigSchema } from "@/config/schema";
import { createTheme } from "@/config/theme";
import { buildGymJsonLd } from "./jsonld";

const config = gymConfigSchema.parse(rawConfig);
const content = {
  ...config,
  theme: createTheme(config.colors),
  siteUrl: "https://gym.example",
};

describe("buildGymJsonLd", () => {
  beforeEach(() => {
    content.siteUrl = "https://gym.example";
  });

  it("describes the gym, address and opening hours from config", () => {
    const json = buildGymJsonLd(content);

    expect(json["@type"]).toBe("ExerciseGym");
    expect(json["@id"]).toBe("https://gym.example/#gym");
    expect(json.name).toBe(config.brand.name);
    expect(json.telephone).toBe(config.contact.phone);
    expect(json.email).toBe(config.contact.email);
    expect(json.address).toMatchObject({
      "@type": "PostalAddress",
      streetAddress: config.contact.address,
      addressCountry: "NG",
    });
    expect(json.sameAs).toEqual(config.socials.map((social) => social.href));
    expect(json.openingHoursSpecification).toHaveLength(3);
    expect(json.openingHoursSpecification?.[0]).toMatchObject({
      "@type": "OpeningHoursSpecification",
      dayOfWeek: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"],
      opens: "06:00",
      closes: "22:00",
    });
  });

  it("emits one NGN offer per plan, linked to the pricing page", () => {
    const json = buildGymJsonLd(content);
    const offers = json.makesOffer ?? [];

    expect(offers).toHaveLength(config.plans.length);
    expect(offers[0]).toMatchObject({
      "@type": "Offer",
      name: config.plans[0].name,
      price: config.plans[0].priceNaira,
      priceCurrency: "NGN",
      url: "https://gym.example/pricing",
    });
    expect(offers.some((offer) => offer.price === 0)).toBe(false);
  });

  it("omits empty optional fields instead of inventing values", () => {
    const json = buildGymJsonLd({
      ...content,
      socials: [],
      plans: [],
      hours: [],
      contact: { ...content.contact, email: "", mapsUrl: "" },
      brand: { ...content.brand, logo: null },
    });

    expect(json.sameAs).toEqual([]);
    expect(json.makesOffer).toBeUndefined();
    expect(json.openingHoursSpecification).toBeUndefined();
    expect(json.email).toBeUndefined();
    expect(json.hasMap).toBeUndefined();
    expect(json.logo).toBeUndefined();
  });
});
