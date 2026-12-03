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
  faqs: [
    {
      question: "What are the membership options available?",
      answer:
        "We offer three membership tiers: Core (access to gym floor and cardio), Pro (includes all classes), and Elite (personal training sessions included). All memberships are month-to-month with no long-term contracts.",
      category: "Membership",
    },
    {
      question: "Can I try the gym before committing?",
      answer:
        "Yes! We offer a complimentary 3-day trial pass so you can experience our facilities, try a class, and meet our trainers before joining.",
      category: "Membership",
    },
    {
      question: "What are your opening hours?",
      answer:
        "We're open Monday–Friday 5:00 AM – 11:00 PM, Saturday–Sunday 7:00 AM – 9:00 PM. Holiday hours may vary and are posted in advance.",
      category: "General",
    },
    {
      question: "Do you have personal trainers available?",
      answer:
        "Absolutely. Our certified personal trainers specialize in strength training, weight loss, athletic performance, and rehabilitation. Book a free consultation to find the right match.",
      category: "Training",
    },
    {
      question: "Are there group fitness classes?",
      answer:
        "Yes, we run 30+ classes weekly including HIIT, Yoga, Spin, Strength, and Mobility. Class schedules are available on our Schedule page and via the member app.",
      category: "Classes",
    },
    {
      question: "Is there parking available?",
      answer:
        "We have a dedicated 50-space parking lot free for members. Street parking is also available on surrounding roads.",
      category: "Facilities",
    },
    {
      question: "Can I bring a guest?",
      answer:
        "Members can bring one guest per visit during staffed hours. Guests must sign a waiver and present photo ID. Guest passes are also available for purchase.",
      category: "Membership",
    },
    {
      question: "What should I wear to the gym?",
      answer:
        "Wear comfortable athletic clothing and clean indoor training shoes. We recommend moisture-wicking fabrics and ask that you avoid jeans, boots, or open-toed footwear on the gym floor.",
      category: "General",
    },
    {
      question: "Do you offer student or corporate discounts?",
      answer:
        "Yes, we offer 15% off for students with valid ID and corporate rates for teams of 5+. Contact our front desk for details and verification.",
      category: "Membership",
    },
    {
      question: "How do I cancel or pause my membership?",
      answer:
        "You can pause for up to 3 months (medical pauses excluded) or cancel anytime with 7 days' notice via the member portal or in person. No cancellation fees.",
      category: "Membership",
    },
  ],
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
