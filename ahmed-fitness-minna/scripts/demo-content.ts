import type { GymConfig } from "../src/config/schema";
import type { MembershipPlanInput } from "../src/config/membership-schema";

export const DEMO_SEED_TAG = "ahmed-fitness-demo-seed";

export const demoGymConfig = {
  brand: {
    name: "LAMAR FITNESS — SAMPLE",
    shortName: "LAMAR",
    tagline: "SAMPLE CONTENT · Train. Transform. Thrive.",
    logo: {
      src: "/content/logo-full.png",
      alt: "LAMAR FITNESS sample site logo",
      width: 1916,
      height: 474,
    },
    logoOnLight: null,
    favicon: "/content/logo.png",
  },
  colors: {
    primary: "#0A0A0A",
    accent: "#E02020",
  },
  contact: {
    phone: "080 0000 0000 (sample)",
    whatsappNumber: "2348000000000",
    email: "hello@sample.lamarfitness.example",
    address: "SAMPLE CONTENT — 1 Demo Close, Minna, Niger State",
    mapsUrl: "",
  },
  hours: [
    { day: "Monday to Friday", opens: "05:30", closes: "21:30" },
    { day: "Saturday", opens: "07:00", closes: "19:00" },
    { day: "Sunday", opens: "08:00", closes: "14:00" },
  ],
  socials: [
    { label: "Instagram (sample)", href: "https://example.com/lamar-fitness-sample" },
  ],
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
    eyebrow: "SAMPLE CONTENT · Built for strength",
    headline: "SAMPLE: Stronger starts here.",
    subtext:
      "SAMPLE CONTENT — this demo site shows how the full website looks with programs, coaches, plans, classes and enquiries filled in. Replace every sample value before launch.",
    primaryCta: "Send a sample enquiry",
    secondaryCta: "View sample plans",
    poster: {
      src: "/content/hero/ahmed-hero-squat.webp",
      alt: "Sample gym photo of a coach spotting an athlete during a barbell squat",
      width: 1792,
      height: 1024,
    },
    slides: [
      {
        src: "/content/hero/ahmed-hero-deadlift.webp",
        alt: "Sample gym photo of an athlete completing a barbell deadlift",
        width: 1792,
        height: 1024,
      },
      {
        src: "/content/hero/ahmed-hero-coaching.webp",
        alt: "Sample gym photo of a trainer coaching a member",
        width: 1792,
        height: 1024,
      },
    ],
    rotationSeconds: 6,
  },
  footer: {
    statement: "SAMPLE: Build your strength. Elevate your performance.",
    blurb:
      "SAMPLE CONTENT — coaching, programs and equipment built for people who train with intent.",
    cta: {
      image: {
        src: "/content/hero/ahmed-hero-coaching.webp",
        alt: "Sample gym photo of a trainer coaching a member through a kettlebell session",
        width: 1792,
        height: 1024,
      },
      headline: "SAMPLE: Your strongest self starts here.",
      subtext:
        "SAMPLE CONTENT — discover how premium coaching and equipment can power your workouts, support your goals and elevate your training.",
      ctaLabel: "Start a sample enquiry",
      ctaHref: "/join",
    },
  },
  features: [
    {
      title: "Coached strength work",
      description: "SAMPLE: Small-group strength coaching with a clear progression each week.",
      icon: "dumbbell",
    },
    {
      title: "Classes through the day",
      description: "SAMPLE: Morning, lunchtime and evening sessions to fit around work.",
      icon: "clock",
    },
    {
      title: "Beginner-friendly floor",
      description: "SAMPLE: Inductions and scaled options so first sessions feel manageable.",
      icon: "users",
    },
    {
      title: "Recovery corner",
      description: "SAMPLE: Mobility tools and quiet space for stretching after training.",
      icon: "heart-pulse",
    },
    {
      title: "Local and accessible",
      description: "SAMPLE: A fictional Minna location used only to demonstrate the layout.",
      icon: "map-pin",
    },
    {
      title: "Clear membership terms",
      description: "SAMPLE: Published plans, benefits and enquiry routes in one place.",
      icon: "shield-check",
    },
  ],
  plans: [],
  testimonials: [],
  programs: [
    {
      slug: "strength-foundations",
      title: "SAMPLE · Strength Foundations",
      description:
        "SAMPLE CONTENT — A four-week introduction to squat, hinge, push and pull patterns with coach-led form checks.",
      level: "Beginner",
      durationMinutes: 60,
      image: {
        src: "/demo-assets/programs/strength.png",
        alt: "Sample strength training rack and barbell",
        width: 1024,
        height: 768,
      },
      womenOnly: false,
    },
    {
      slug: "conditioning-circuit",
      title: "SAMPLE · Conditioning Circuit",
      description:
        "SAMPLE CONTENT — Short, energetic circuits using rowers, bikes, sleds and bodyweight stations.",
      level: "All levels",
      durationMinutes: 45,
      image: {
        src: "/demo-assets/programs/conditioning.png",
        alt: "Sample cardio and conditioning area",
        width: 1024,
        height: 768,
      },
      womenOnly: false,
    },
    {
      slug: "barbell-basics",
      title: "SAMPLE · Barbell Basics",
      description:
        "SAMPLE CONTENT — A patient barbell session for people who want to learn to lift with confidence.",
      level: "Intermediate",
      durationMinutes: 75,
      image: {
        src: "/demo-assets/brand/barbell.png",
        alt: "Sample loaded barbell in a dark gym",
        width: 1792,
        height: 1024,
      },
      womenOnly: false,
    },
    {
      slug: "mobility-recovery",
      title: "SAMPLE · Mobility & Recovery",
      description:
        "SAMPLE CONTENT — Guided mobility, breathing and recovery work to support the rest of your week.",
      level: "All levels",
      durationMinutes: 40,
      image: {
        src: "/demo-assets/programs/mobility.png",
        alt: "Sample mobility and recovery corner",
        width: 1024,
        height: 768,
      },
      womenOnly: true,
    },
  ],
  schedule: [
    {
      id: "sample-mon-strength",
      programSlug: "strength-foundations",
      day: "Monday",
      startTime: "06:00",
      durationMinutes: 60,
      trainerSlug: "ada-demo",
      womenOnly: false,
      notes: "SAMPLE slot",
    },
    {
      id: "sample-mon-conditioning",
      programSlug: "conditioning-circuit",
      day: "Monday",
      startTime: "18:00",
      durationMinutes: 45,
      trainerSlug: "tunde-demo",
      womenOnly: false,
      notes: "SAMPLE slot",
    },
    {
      id: "sample-tue-mobility",
      programSlug: "mobility-recovery",
      day: "Tuesday",
      startTime: "07:00",
      durationMinutes: 40,
      trainerSlug: "zainab-demo",
      womenOnly: true,
      notes: "SAMPLE women-only slot",
    },
    {
      id: "sample-wed-barbell",
      programSlug: "barbell-basics",
      day: "Wednesday",
      startTime: "18:30",
      durationMinutes: 75,
      trainerSlug: "ada-demo",
      womenOnly: false,
      notes: "SAMPLE slot",
    },
    {
      id: "sample-thu-conditioning",
      programSlug: "conditioning-circuit",
      day: "Thursday",
      startTime: "17:30",
      durationMinutes: 45,
      trainerSlug: "tunde-demo",
      womenOnly: false,
      notes: "SAMPLE slot",
    },
    {
      id: "sample-fri-strength",
      programSlug: "strength-foundations",
      day: "Friday",
      startTime: "06:30",
      durationMinutes: 60,
      trainerSlug: "ada-demo",
      womenOnly: false,
      notes: "SAMPLE slot",
    },
    {
      id: "sample-sat-mobility",
      programSlug: "mobility-recovery",
      day: "Saturday",
      startTime: "09:00",
      durationMinutes: 40,
      trainerSlug: "zainab-demo",
      womenOnly: false,
      notes: "SAMPLE slot",
    },
    {
      id: "sample-sat-conditioning",
      programSlug: "conditioning-circuit",
      day: "Saturday",
      startTime: "10:30",
      durationMinutes: 45,
      trainerSlug: "tunde-demo",
      womenOnly: false,
      notes: "SAMPLE slot",
    },
  ],
  trainers: [
    {
      slug: "ada-demo",
      name: "SAMPLE Coach Ada Demo",
      role: "Strength coach (sample profile)",
      bio: "SAMPLE CONTENT — A fictional coach profile used to demonstrate the trainer page. Ada does not represent a real member of staff.",
      photo: {
        src: "/demo-assets/trainers/ada.png",
        alt: "Faceless illustrated sample strength coach",
        width: 768,
        height: 1024,
      },
      specialties: ["Squat and hinge technique", "Beginner barbell work", "Sample programming"],
    },
    {
      slug: "tunde-demo",
      name: "SAMPLE Coach Tunde Demo",
      role: "Conditioning coach (sample profile)",
      bio: "SAMPLE CONTENT — A fictional coach profile used to demonstrate the trainer page. Tunde does not represent a real member of staff.",
      photo: {
        src: "/demo-assets/trainers/tunde.png",
        alt: "Faceless illustrated sample conditioning coach",
        width: 768,
        height: 1024,
      },
      specialties: ["Circuits", "Rowing technique", "Sample class pacing"],
    },
    {
      slug: "zainab-demo",
      name: "SAMPLE Coach Zainab Demo",
      role: "Mobility coach (sample profile)",
      bio: "SAMPLE CONTENT — A fictional coach profile used to demonstrate the trainer page. Zainab does not represent a real member of staff.",
      photo: {
        src: "/demo-assets/trainers/zainab.png",
        alt: "Faceless illustrated sample mobility coach",
        width: 768,
        height: 1024,
      },
      specialties: ["Mobility flows", "Recovery habits", "Sample women-only sessions"],
    },
  ],
  gallery: [
    {
      id: "28b5c604-a25e-4a8b-b2d1-cb7ab674518d",
      label: "",
      image: {
        src: "/content/gallery/306174474675481372.jpg",
        alt: "our coaches in action",
        width: 736,
        height: 979,
      },
    },
    {
      id: "21fbd019-2019-43c5-aea7-3ca88f7bda16",
      label: "",
      image: {
        src: "/content/gallery/830069775083351856.jpg",
        alt: "our belove coach amara",
        width: 736,
        height: 1133,
      },
    },
    {
      id: "demo-hero-deadlift",
      label: "Deadlift session",
      image: {
        src: "/content/hero/ahmed-hero-deadlift.webp",
        alt: "Athlete completing a barbell deadlift in a dark gym",
        width: 1792,
        height: 1024,
      },
    },
    {
      id: "demo-hero-coaching",
      label: "Personal coaching",
      image: {
        src: "/content/hero/ahmed-hero-coaching.webp",
        alt: "Coach guiding a member through a kettlebell swing",
        width: 1792,
        height: 1024,
      },
    },
    {
      id: "demo-hero-squat",
      label: "Squat technique",
      image: {
        src: "/content/hero/ahmed-hero-squat.webp",
        alt: "Coach spotting an athlete during a barbell back squat",
        width: 1792,
        height: 1024,
      },
    },
    {
      id: "sample-gallery-reception",
      label: "SAMPLE · Reception & lounge",
      image: {
        src: "/demo-assets/gallery/reception.png",
        alt: "Sample gym reception and lounge",
        width: 1024,
        height: 1024,
      },
    },
    {
      id: "sample-gallery-studio",
      label: "SAMPLE · Group studio",
      image: {
        src: "/demo-assets/gallery/studio.png",
        alt: "Sample group fitness studio",
        width: 1024,
        height: 1024,
      },
    },
    {
      id: "sample-gallery-lockers",
      label: "SAMPLE · Locker rooms",
      image: {
        src: "/demo-assets/gallery/lockers.png",
        alt: "Sample changing and locker area",
        width: 1024,
        height: 1024,
      },
    },
    {
      id: "sample-gallery-strength",
      label: "SAMPLE · Strength floor",
      image: {
        src: "/demo-assets/programs/strength.png",
        alt: "Sample strength training floor",
        width: 1024,
        height: 768,
      },
    },
    {
      id: "sample-gallery-conditioning",
      label: "SAMPLE · Conditioning zone",
      image: {
        src: "/demo-assets/programs/conditioning.png",
        alt: "Sample conditioning area",
        width: 1024,
        height: 768,
      },
    },
    {
      id: "sample-gallery-mobility",
      label: "SAMPLE · Mobility corner",
      image: {
        src: "/demo-assets/programs/mobility.png",
        alt: "Sample mobility and recovery corner",
        width: 1024,
        height: 768,
      },
    },
  ],
  faqs: [
    {
      question: "SAMPLE: Do I need experience to start?",
      answer:
        "SAMPLE ANSWER — No experience is required in this demo scenario. A real answer must be confirmed by the gym owner before publication.",
      category: "Getting started",
    },
    {
      question: "SAMPLE: How do I book a first session?",
      answer:
        "SAMPLE ANSWER — Use the enquiry form to ask about an induction. This is demo copy, not a real booking process.",
      category: "Getting started",
    },
    {
      question: "SAMPLE: What should I bring?",
      answer:
        "SAMPLE ANSWER — Comfortable clothing, water and trainers. Replace this answer with the gym's real policy.",
      category: "Visiting",
    },
    {
      question: "SAMPLE: Are there women-only sessions?",
      answer:
        "SAMPLE ANSWER — The demo timetable includes one labelled women-only slot to show how it appears. Confirm real availability with the owner.",
      category: "Classes",
    },
    {
      question: "SAMPLE: How do memberships work?",
      answer:
        "SAMPLE ANSWER — This demo shows published plans and an enquiry route. Real prices, durations and terms must be supplied by the owner.",
      category: "Membership",
    },
    {
      question: "SAMPLE: Where is the gym?",
      answer:
        "SAMPLE ANSWER — The address on this demo site is fictional. Replace it with the real Minna address before launch.",
      category: "Visiting",
    },
  ],
  about: {
    title: "SAMPLE: A gym site ready to be made real",
    intro:
      "SAMPLE CONTENT — This page demonstrates how the About section looks when the owner supplies real copy.",
    paragraphs: [
      "SAMPLE PARAGRAPH — Lamar Fitness is presented here with fictional demo copy. It is not a claim about the real business, its history or its results.",
      "SAMPLE PARAGRAPH — Replace this text with the gym's real story, values and facilities. Keep claims specific and verifiable.",
    ],
    image: {
      src: "/demo-assets/brand/about.png",
      alt: "Sample gym training floor",
      width: 1536,
      height: 1024,
    },
    secondaryImage: {
      src: "/demo-assets/brand/barbell.png",
      alt: "Sample barbell detail in a dark gym",
      width: 1792,
      height: 1024,
    },
  },
  leadForm: {
    enabled: true,
    redirectToWhatsApp: false,
    consent:
      "SAMPLE CONSENT — I agree to be contacted about this demo enquiry. Replace this wording and the privacy notice with the gym's real policy.",
    successTitle: "Sample enquiry received",
    successBody:
      "SAMPLE CONTENT — In this demo the enquiry was saved for staff to review. No real email was sent.",
    alreadyBody:
      "SAMPLE CONTENT — This demo enquiry already exists, so it was not duplicated.",
  },
  legal: {
    privacy: {
      title: "SAMPLE Privacy Notice",
      intro:
        "SAMPLE CONTENT — This privacy notice is placeholder copy for the demo database and must be replaced by the gym's real policy.",
      sections: [
        {
          title: "SAMPLE: What this demo stores",
          paragraphs: [
            "SAMPLE PARAGRAPH — Enquiries and newsletter consent records are stored in the local demo database so staff can review them.",
          ],
        },
        {
          title: "SAMPLE: Contact",
          paragraphs: [
            "SAMPLE PARAGRAPH — Replace this section with the gym's real contact and data-protection details.",
          ],
        },
      ],
    },
    terms: {
      title: "SAMPLE Website Terms",
      intro:
        "SAMPLE CONTENT — These terms are placeholder copy for the demo database and must be replaced before launch.",
      sections: [
        {
          title: "SAMPLE: Demo use",
          paragraphs: [
            "SAMPLE PARAGRAPH — This website is populated with fictional content for local demonstration only.",
          ],
        },
        {
          title: "SAMPLE: Membership terms",
          paragraphs: [
            "SAMPLE PARAGRAPH — Real membership terms, cancellation rules and payment conditions must be supplied by the owner.",
          ],
        },
      ],
    },
  },
  seo: {
    title: "LAMAR FITNESS — SAMPLE demo site",
    description:
      "SAMPLE CONTENT: A fully populated local demo of the LAMAR FITNESS website. Replace all sample copy, contacts and imagery before launch.",
    ogImage: {
      src: "/demo-assets/brand/hero.png",
      alt: "Sample gym interior",
      width: 1792,
      height: 1024,
    },
  },
} satisfies GymConfig;

export const demoSiteContent = {
  programs: demoGymConfig.programs,
  schedule: demoGymConfig.schedule,
  trainers: demoGymConfig.trainers,
};

/**
 * The gym's published lineup. Names, durations and prices are the rates the owner supplied; benefits
 * stay marked as sample text because only the gym can confirm what a membership includes, and the two
 * plans with nothing confirmed deliberately ship an empty list so the cards prove the no-benefits path.
 *
 * Seeded ids are positional (see scripts/seed-demo.ts), so reorder this list only together with the
 * assertions in e2e/demo-content.spec.ts.
 */
export const demoPlans: Array<MembershipPlanInput & { status: "published" }> = [
  {
    name: "Daily Pass",
    description: "",
    priceNaira: 1_000,
    duration: 1,
    durationUnit: "day",
    benefits: ["SAMPLE: One day of gym access"],
    accessRestrictions: {
      allowedWeekdays: [],
      timeWindows: [],
      timezone: "",
      allowedFacilityIds: [],
    },
    displayOrder: 10,
    status: "published",
  },
  {
    name: "Monthly Membership",
    description: "",
    priceNaira: 25_000,
    duration: 1,
    durationUnit: "month",
    benefits: ["SAMPLE: Unlimited gym access", "SAMPLE: Group classes", "SAMPLE: One induction"],
    accessRestrictions: {
      allowedWeekdays: [],
      timeWindows: [],
      timezone: "",
      allowedFacilityIds: [],
    },
    displayOrder: 20,
    status: "published",
  },
  {
    name: "Quarterly Membership",
    description: "",
    priceNaira: 75_000,
    duration: 3,
    durationUnit: "month",
    benefits: ["SAMPLE: Unlimited gym access", "SAMPLE: Group classes", "SAMPLE: Quarterly check-in"],
    accessRestrictions: {
      allowedWeekdays: [],
      timeWindows: [],
      timezone: "",
      allowedFacilityIds: [],
    },
    displayOrder: 30,
    status: "published",
  },
  {
    name: "Student Semester",
    description: "",
    priceNaira: 75_000,
    duration: 3,
    durationUnit: "month",
    // Nothing has been confirmed about what a student plan includes, so nothing is claimed here.
    benefits: [],
    accessRestrictions: {
      allowedWeekdays: [],
      timeWindows: [],
      timezone: "",
      allowedFacilityIds: [],
    },
    displayOrder: 40,
    status: "published",
  },
  {
    name: "Annual Membership",
    description: "",
    priceNaira: 300_000,
    duration: 12,
    durationUnit: "month",
    benefits: [],
    accessRestrictions: {
      allowedWeekdays: [],
      timeWindows: [],
      timezone: "",
      allowedFacilityIds: [],
    },
    displayOrder: 50,
    status: "published",
  },
];
