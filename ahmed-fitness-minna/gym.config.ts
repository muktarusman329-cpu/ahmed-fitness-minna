import type { GymConfig } from "./src/config/schema";

export const rawConfig = {
  brand: {
    name: "AHMED FITNESS",
    shortName: "AHMED",
    tagline: "TRAIN. TRANSFORM. THRIVE.",
    logo: {
      src: "/content/logo-full.png",
      alt: "AHMED FITNESS — Train. Transform. Thrive.",
      width: 2000,
      height: 700,
    },
    favicon: "/content/logo.png",
  },
  colors: {
    primary: "#1C1C1C",
    accent: "#FF6B3D",
  },
  contact: {
    phone: "",
    whatsappNumber: "",
    email: "",
    address: "",
    mapsUrl: "",
  },
  hours: [],
  socials: [],
  navigation: [
    { label: "Programs", href: "/programs" },
    { label: "Schedule", href: "/schedule" },
    { label: "Pricing", href: "/pricing" },
    { label: "Trainers", href: "/trainers" },
    { label: "Gallery", href: "/gallery" },
    { label: "FAQ", href: "/faq" },
    { label: "About", href: "/about" },
    { label: "Contact", href: "/contact" },
  ],
  hero: {
    headline: "AHMED FITNESS",
    subtext: "",
    primaryCta: "",
    secondaryCta: "",
    poster: null,
  },
  features: [],
  plans: [],
  programs: [],
  schedule: [],
  trainers: [],
  testimonials: [],
  gallery: [],
  // No FAQ answers are published until the owner confirms each one.
  faqs: [],
  about: {
    title: "",
    intro: "",
    paragraphs: [],
    image: null,
  },
  leadForm: {
    enabled: false,
    redirectToWhatsApp: false,
  },
  legal: {},
  seo: {
    title: "AHMED FITNESS",
    description: "TRAIN. TRANSFORM. THRIVE.",
    ogImage: null,
  },
} satisfies GymConfig;
