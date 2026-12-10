export type SettingsIconName =
  | "overview"
  | "identity"
  | "palette"
  | "layout"
  | "contact"
  | "share"
  | "search"
  | "navigation"
  | "document";

export const websiteSettingsPages = [
  {
    id: "overview",
    href: "/admin/settings",
    label: "Overview",
    description: "Publishing status and a summary of your website configuration.",
    icon: "overview",
    group: "Workspace",
  },
  {
    id: "general",
    href: "/admin/settings/general",
    label: "General information",
    description: "Business identity and the description shown on the About page.",
    icon: "identity",
    group: "Site identity",
  },
  {
    id: "branding",
    href: "/admin/settings/branding",
    label: "Branding & appearance",
    description: "Logo, favicon, brand colours and approved page imagery.",
    icon: "palette",
    group: "Site identity",
  },
  {
    id: "homepage",
    href: "/admin/settings/homepage",
    label: "Homepage content",
    description: "Hero, About, features, gallery, FAQs and the enquiry form.",
    icon: "layout",
    group: "Published content",
  },
  {
    id: "footer",
    href: "/admin/settings/footer",
    label: "Footer & CTA banner",
    description: "The pre-footer banner, footer statement and newsletter block.",
    icon: "layout",
    group: "Published content",
  },
  {
    id: "navigation",
    href: "/admin/settings/navigation",
    label: "Site navigation",
    description: "The public website navigation labels and local destinations.",
    icon: "navigation",
    group: "Published content",
  },
  {
    id: "contact",
    href: "/admin/settings/contact",
    label: "Contact information",
    description: "Business contact details, location and opening hours.",
    icon: "contact",
    group: "Business details",
  },
  {
    id: "social",
    href: "/admin/settings/social",
    label: "Social media",
    description: "Public social profile links shown across the website.",
    icon: "share",
    group: "Business details",
  },
  {
    id: "seo",
    href: "/admin/settings/seo",
    label: "SEO & metadata",
    description: "Search metadata and the social-sharing preview image.",
    icon: "search",
    group: "Discovery & compliance",
  },
  {
    id: "legal",
    href: "/admin/settings/legal",
    label: "Legal pages",
    description: "Published privacy and terms pages, including their sections.",
    icon: "document",
    group: "Discovery & compliance",
  },
] as const satisfies ReadonlyArray<{
  id: string;
  href: string;
  label: string;
  description: string;
  icon: SettingsIconName;
  group: string;
}>;

export type WebsiteSettingsPageId = (typeof websiteSettingsPages)[number]["id"];
export type WebsiteSettingsCategory = Exclude<WebsiteSettingsPageId, "overview">;
export type WebsiteSettingsPage = (typeof websiteSettingsPages)[number];

export function getWebsiteSettingsPage(id: string) {
  return websiteSettingsPages.find((page) => page.id === id);
}
