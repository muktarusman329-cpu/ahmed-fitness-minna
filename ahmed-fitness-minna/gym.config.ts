import type { GymConfig } from "./src/config/schema";

export const rawConfig = {
  brand: {
    name: "LAMAR FITNESS",
    shortName: "LAMAR",
    tagline: "TRAIN. TRANSFORM. THRIVE.",
    logo: {
      src: "/content/logo-full.png",
      alt: "LAMAR FITNESS — Train. Transform. Thrive.",
      width: 1916,
      height: 474,
    },
    logoOnLight: {
      src: "/content/brand/lamar-logo-dark.png",
      alt: "LAMAR FITNESS",
      width: 1952,
      height: 490,
    },
    favicon: "/content/logo.png",
  },
  colors: {
    primary: "#0A0A0A",
    accent: "#E02020",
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
    eyebrow: "Built for strength",
    headline: "Build Your Strongest Self.",
    subtext: "Premium coaching and equipment designed for powerful workouts in the gym and at home.",
    primaryCta: "Join now",
    secondaryCta: "Explore programs",
    poster: {
      src: "/content/hero/ahmed-hero-squat.webp",
      alt: "Coach spotting an athlete during a barbell back squat in the LAMAR FITNESS gym",
      width: 1792,
      height: 1024,
    },
    slides: [
      {
        src: "/content/hero/ahmed-hero-deadlift.webp",
        alt: "Athlete completing a heavy barbell deadlift under warm gym lighting",
        width: 1792,
        height: 1024,
      },
      {
        src: "/content/hero/ahmed-hero-coaching.webp",
        alt: "Trainer coaching a member through a kettlebell workout",
        width: 1792,
        height: 1024,
      },
    ],
    rotationSeconds: 6,
  },
  footer: {
    statement: "Build Your Strength. Elevate Your Performance.",
    blurb: "Coaching, programs and equipment built for people who train with intent.",
    cta: {
      image: {
        src: "/content/hero/ahmed-hero-coaching.webp",
        alt: "Trainer guiding a member through a kettlebell session at LAMAR FITNESS",
        width: 1792,
        height: 1024,
      },
      headline: "Your Strongest Self Starts Here.",
      subtext:
        "Discover premium coaching and equipment designed to power your workouts, support your goals, and elevate your training.",
      ctaLabel: "Join now",
      ctaHref: "/join",
    },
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
    title: "LAMAR FITNESS",
    description: "TRAIN. TRANSFORM. THRIVE.",
    ogImage: null,
  },
} satisfies GymConfig;
