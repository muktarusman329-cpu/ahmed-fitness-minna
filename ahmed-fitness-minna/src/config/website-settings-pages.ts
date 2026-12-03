export const websiteSettingsPages = [
  {
    id: "overview",
    href: "/admin/settings",
    label: "Overview",
    description: "Publishing status and a summary of your website configuration.",
  },
  {
    id: "general",
    href: "/admin/settings/general",
    label: "General information",
    description: "Business identity and the description shown on the About page.",
  },
  {
    id: "branding",
    href: "/admin/settings/branding",
    label: "Branding & appearance",
    description: "Logo, favicon, brand colors and approved page imagery.",
  },
  {
    id: "homepage",
    href: "/admin/settings/homepage",
    label: "Homepage content",
    description: "Hero content, features, FAQs, gallery and enquiry form.",
  },
  {
    id: "contact",
    href: "/admin/settings/contact",
    label: "Contact information",
    description: "Business contact details, location and opening hours.",
  },
  {
    id: "social",
    href: "/admin/settings/social",
    label: "Social media",
    description: "Public social profile links shown across the website.",
  },
  {
    id: "seo",
    href: "/admin/settings/seo",
    label: "SEO & metadata",
    description: "Search metadata and the social-sharing preview image.",
  },
  {
    id: "navigation",
    href: "/admin/settings/navigation",
    label: "Site navigation",
    description: "The public website navigation labels and local destinations.",
  },
  {
    id: "legal",
    href: "/admin/settings/legal",
    label: "Legal pages",
    description: "Published privacy and terms pages, including their sections.",
  },
] as const;

export type WebsiteSettingsPageId = (typeof websiteSettingsPages)[number]["id"];
export type WebsiteSettingsCategory = Exclude<WebsiteSettingsPageId, "overview">;

export function getWebsiteSettingsPage(id: string) {
  return websiteSettingsPages.find((page) => page.id === id);
}
