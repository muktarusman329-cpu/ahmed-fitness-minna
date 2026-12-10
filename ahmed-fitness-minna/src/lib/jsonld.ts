import { dayNames } from "@/config/days";
import type { SiteContent } from "@/server/content";

const dayLookup = new Map(dayNames.map((day) => [day.toLowerCase(), day]));

export type JsonLdOfferPlan = {
  name: string;
  priceNaira: number;
  benefits: string[];
};

/** Expands labels such as "Monday to Friday" into schema.org day names. */
export function expandDayLabel(label: string): string[] {
  const normalized = label.trim().toLowerCase();
  const exact = dayLookup.get(normalized);
  if (exact) return [exact];

  const match = normalized.match(
    /^(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\s*(?:to|–|—|-)\s*(monday|tuesday|wednesday|thursday|friday|saturday|sunday)$/,
  );
  if (!match) return [];

  const start = dayNames.indexOf(dayLookup.get(match[1])!);
  const end = dayNames.indexOf(dayLookup.get(match[2])!);
  if (start < 0 || end < 0) return [];

  const days: string[] = [];
  for (let index = start; ; index = (index + 1) % dayNames.length) {
    days.push(dayNames[index]);
    if (index === end || days.length > dayNames.length) break;
  }
  return days;
}

export function buildGymJsonLd(content: SiteContent, plans: JsonLdOfferPlan[]) {
  const url = content.siteUrl;
  const absolute = (path: string) => (url ? new URL(path, url).toString() : undefined);

  const openingHoursSpecification = content.hours.flatMap((entry) => {
    const days = expandDayLabel(entry.day);
    if (days.length === 0) return [];
    return [
      {
        "@type": "OpeningHoursSpecification",
        dayOfWeek: days,
        opens: entry.opens,
        closes: entry.closes,
      },
    ];
  });

  const offers = plans.map((plan) => ({
    "@type": "Offer",
    name: plan.name,
    price: plan.priceNaira,
    priceCurrency: "NGN",
    description: plan.benefits.join(". "),
    url: absolute("/pricing"),
  }));

  return {
    "@context": "https://schema.org",
    "@type": "ExerciseGym",
    "@id": url ? `${url}/#gym` : undefined,
    name: content.brand.name,
    description: content.seo.description,
    url: url ?? undefined,
    image: content.seo.ogImage ? absolute(content.seo.ogImage.src) : undefined,
    logo: content.brand.logo ? absolute(content.brand.logo.src) : undefined,
    telephone: content.contact.phone || undefined,
    email: content.contact.email || undefined,
    sameAs: content.socials.map((social) => social.href),
    hasMap: content.contact.mapsUrl || undefined,
    address: content.contact.address
      ? {
          "@type": "PostalAddress",
          streetAddress: content.contact.address,
        }
      : undefined,
    openingHoursSpecification:
      openingHoursSpecification.length > 0 ? openingHoursSpecification : undefined,
    makesOffer: offers.length > 0 ? offers : undefined,
  };
}
