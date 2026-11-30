import type { GymConfig } from "./src/config/schema";

/**
 * Everything gym-specific lives in this file.
 * Replace the demo values, run `npm run validate:config`, then build.
 */
export const rawConfig = {
  isDemo: true,
  demoNotice:
    "Demo site: sample content. Replace the gym details, images and demo flag in gym.config.ts before launch.",

  brand: {
    name: "Apex Demo Gym",
    shortName: "Apex",
    tagline: "A sample gym site built to sell",
    logo: {
      src: "/content/logo.svg",
      alt: "Apex Demo Gym mark",
      width: 64,
      height: 64,
    },
    favicon: "/content/logo.svg",
  },

  colors: {
    primary: "#7C3AED",
    accent: "#22D3EE",
  },

  contact: {
    phone: "+234 800 000 0000",
    whatsappNumber: "2348000000000",
    email: "hello@apexdemo.example",
    address: "24 Sample Road, Minna, Niger State, Nigeria",
    mapsUrl: "https://www.google.com/maps/search/?api=1&query=Minna%2C+Niger+State",
  },

  hours: [
    { day: "Monday to Friday", opens: "06:00", closes: "22:00" },
    { day: "Saturday", opens: "07:00", closes: "20:00" },
    { day: "Sunday", opens: "09:00", closes: "18:00" },
  ],

  socials: [
    { label: "Instagram", href: "https://example.com/apex-demo-gym/instagram" },
    { label: "Facebook", href: "https://example.com/apex-demo-gym/facebook" },
  ],

  navigation: [
    { label: "Programs", href: "/programs" },
    { label: "Schedule", href: "/schedule" },
    { label: "Pricing", href: "/pricing" },
    { label: "Trainers", href: "/trainers" },
    { label: "Gallery", href: "/gallery" },
    { label: "About", href: "/about" },
    { label: "Contact", href: "/contact" },
  ],

  hero: {
    headline: "Train with intent in Minna",
    subtext:
      "Coaching, strength work and conditioning under one roof. Book a free trial and we’ll confirm your first session before you arrive.",
    primaryCta: "Book a free trial",
    secondaryCta: "See plans",
    poster: {
      src: "/content/hero-poster.webp",
      alt: "Abstract violet studio scene with a barbell",
      width: 1600,
      height: 1200,
    },
    // Optional artist-supplied GLB. See ARTIST_BRIEF.md before replacing the
    // procedural bar. Keep it null until the file passes the brief's checks.
    model: null,
  },

  features: [
    {
      title: "Coaching that corrects",
      description:
        "Every session is led by a coach who watches your form and adjusts the plan as you get stronger.",
      icon: "users",
    },
    {
      title: "Equipment for real training",
      description:
        "Racks, barbells, plates and conditioning tools that stand up to daily use, not a showroom set.",
      icon: "dumbbell",
    },
    {
      title: "A room that shows up",
      description:
        "Open early, open late, and built for people who train around work, school and family.",
      icon: "clock",
    },
    {
      title: "Close to the city centre",
      description:
        "A short trip from the centre of Minna, with parking and a straightforward walk-in process.",
      icon: "map-pin",
    },
  ],

  plans: [
    {
      slug: "basic",
      name: "Basic",
      priceNaira: 18000,
      billingPeriod: "per month",
      features: [
        "Full gym access during opening hours",
        "One induction session",
        "Locker and changing room access",
      ],
      highlighted: false,
      plateCount: 3,
      plateTone: "lavender",
    },
    {
      slug: "premium",
      name: "Premium",
      priceNaira: 28000,
      billingPeriod: "per month",
      features: [
        "Everything in Basic",
        "Two coached sessions each week",
        "Monthly progress review",
        "Guest pass each month",
      ],
      highlighted: true,
      plateCount: 4,
      plateTone: "primary",
    },
    {
      slug: "elite",
      name: "Elite",
      priceNaira: 42000,
      billingPeriod: "per month",
      features: [
        "Everything in Premium",
        "Weekly one-to-one coaching",
        "Personal programme written for you",
        "Priority class booking",
      ],
      highlighted: false,
      plateCount: 5,
      plateTone: "accent",
    },
  ],

  programs: [
    {
      slug: "strength-foundations",
      title: "Strength Foundations",
      description:
        "Learn the squat, hinge, press and pull with a coach beside you. Small groups, steady progress and a programme you can repeat.",
      level: "Beginner",
      durationMinutes: 60,
      womenOnly: false,
      image: {
        src: "/content/demo/programs-strength-01.webp",
        alt: "Barbell and weight plates on a dark gym floor",
        width: 1137,
        height: 853,
      },
    },
    {
      slug: "hiit-circuit",
      title: "HIIT Circuit",
      description:
        "Short, hard conditioning rounds that mix bodyweight work, kettlebells and sled pushes. Scaled for every fitness level.",
      level: "All levels",
      durationMinutes: 45,
      womenOnly: false,
      image: {
        src: "/content/programs/hiit.webp",
        alt: "Abstract cyan placeholder for the conditioning program",
        width: 1200,
        height: 900,
      },
    },
    {
      slug: "mobility-recovery",
      title: "Mobility and Recovery",
      description:
        "A slower session for hips, shoulders and spine, with breathing work and guided stretches you can use at home.",
      level: "All levels",
      durationMinutes: 40,
      womenOnly: false,
      image: {
        src: "/content/programs/mobility.webp",
        alt: "Abstract lavender placeholder for the mobility program",
        width: 1200,
        height: 900,
      },
    },
    {
      slug: "womens-strength",
      title: "Women’s Strength",
      description:
        "A women-only introduction to lifting with a coach-led warm-up, technique work and a supportive group.",
      level: "Beginner",
      durationMinutes: 60,
      womenOnly: true,
      image: {
        src: "/content/programs/womens-strength.webp",
        alt: "Abstract violet placeholder for the women’s strength program",
        width: 1200,
        height: 900,
      },
    },
    {
      slug: "boxing-basics",
      title: "Boxing Basics",
      description:
        "Stance, footwork and simple combinations on pads. No sparring, no pressure, plenty of repetition.",
      level: "Intermediate",
      durationMinutes: 50,
      womenOnly: false,
      image: {
        src: "/content/programs/boxing.webp",
        alt: "Abstract navy and cyan placeholder for the boxing program",
        width: 1200,
        height: 900,
      },
    },
  ],

  trainers: [
    {
      slug: "amara-okoro",
      name: "Amara Okoro",
      role: "Head coach, strength",
      bio: "Amara has spent a decade coaching lifters from their first squat to their first competition. She keeps sessions simple, precise and calm.",
      specialties: ["Barbell strength", "Beginner coaching", "Powerlifting"],
      photo: {
        src: "/content/trainers/amara.webp",
        alt: "Abstract portrait placeholder for Amara Okoro",
        width: 800,
        height: 800,
      },
    },
    {
      slug: "tunde-bello",
      name: "Tunde Bello",
      role: "Conditioning coach",
      bio: "Tunde builds conditioning sessions that leave room for recovery. Expect short rounds, clear targets and a lot of encouragement.",
      specialties: ["Conditioning", "Kettlebells", "Boxing"],
      photo: {
        src: "/content/trainers/tunde.webp",
        alt: "Abstract portrait placeholder for Tunde Bello",
        width: 800,
        height: 800,
      },
    },
    {
      slug: "zainab-musa",
      name: "Zainab Musa",
      role: "Mobility and recovery coach",
      bio: "Zainab helps members move without pain. Her sessions mix mobility, breathing and strength work that supports the rest of your week.",
      specialties: ["Mobility", "Recovery", "Pre- and post-natal training"],
      photo: {
        src: "/content/trainers/zainab.webp",
        alt: "Abstract portrait placeholder for Zainab Musa",
        width: 800,
        height: 800,
      },
    },
  ],

  schedule: [
    {
      id: "mon-strength-0600",
      programSlug: "strength-foundations",
      day: "Monday",
      startTime: "06:00",
      durationMinutes: 60,
      trainerSlug: "amara-okoro",
      womenOnly: false,
      notes: "Bring shoes with a flat sole.",
    },
    {
      id: "mon-hiit-1800",
      programSlug: "hiit-circuit",
      day: "Monday",
      startTime: "18:00",
      durationMinutes: 45,
      trainerSlug: "tunde-bello",
      womenOnly: false,
      notes: "",
    },
    {
      id: "tue-mobility-0700",
      programSlug: "mobility-recovery",
      day: "Tuesday",
      startTime: "07:00",
      durationMinutes: 40,
      trainerSlug: "zainab-musa",
      womenOnly: false,
      notes: "Mats provided.",
    },
    {
      id: "tue-womens-1800",
      programSlug: "womens-strength",
      day: "Tuesday",
      startTime: "18:00",
      durationMinutes: 60,
      trainerSlug: "amara-okoro",
      womenOnly: true,
      notes: "Women-only session.",
    },
    {
      id: "wed-hiit-0630",
      programSlug: "hiit-circuit",
      day: "Wednesday",
      startTime: "06:30",
      durationMinutes: 45,
      trainerSlug: "tunde-bello",
      womenOnly: false,
      notes: "",
    },
    {
      id: "wed-strength-1900",
      programSlug: "strength-foundations",
      day: "Wednesday",
      startTime: "19:00",
      durationMinutes: 60,
      trainerSlug: "amara-okoro",
      womenOnly: false,
      notes: "",
    },
    {
      id: "thu-boxing-1800",
      programSlug: "boxing-basics",
      day: "Thursday",
      startTime: "18:00",
      durationMinutes: 50,
      trainerSlug: "tunde-bello",
      womenOnly: false,
      notes: "Hand wraps available at reception.",
    },
    {
      id: "fri-mobility-0700",
      programSlug: "mobility-recovery",
      day: "Friday",
      startTime: "07:00",
      durationMinutes: 40,
      trainerSlug: "zainab-musa",
      womenOnly: false,
      notes: "",
    },
    {
      id: "fri-strength-1800",
      programSlug: "strength-foundations",
      day: "Friday",
      startTime: "18:00",
      durationMinutes: 60,
      trainerSlug: "amara-okoro",
      womenOnly: false,
      notes: "",
    },
    {
      id: "sat-hiit-0800",
      programSlug: "hiit-circuit",
      day: "Saturday",
      startTime: "08:00",
      durationMinutes: 45,
      trainerSlug: "tunde-bello",
      womenOnly: false,
      notes: "",
    },
    {
      id: "sat-womens-0900",
      programSlug: "womens-strength",
      day: "Saturday",
      startTime: "09:00",
      durationMinutes: 60,
      trainerSlug: "amara-okoro",
      womenOnly: true,
      notes: "Women-only session.",
    },
    {
      id: "sun-mobility-1000",
      programSlug: "mobility-recovery",
      day: "Sunday",
      startTime: "10:00",
      durationMinutes: 40,
      trainerSlug: "zainab-musa",
      womenOnly: false,
      notes: "A good session after a hard week.",
    },
  ],

  testimonials: [
    {
      name: "Sample member",
      quote:
        "I had never touched a barbell before. The coaches started with the basics and I now train three times a week without guessing what to do.",
      detail: "Sample testimonial for the demo site",
    },
    {
      name: "Sample member",
      quote:
        "The evening classes fit around my work. I book on my phone, arrive, and someone has the session ready.",
      detail: "Sample testimonial for the demo site",
    },
    {
      name: "Sample member",
      quote:
        "The mobility session fixed the back ache I had been ignoring for months. I wish I had started sooner.",
      detail: "Sample testimonial for the demo site",
    },
  ],

  gallery: [
    {
      id: "floor",
      image: {
        src: "/content/gallery/gym-1.webp",
        alt: "Abstract violet placeholder for a gym floor photo",
        width: 1400,
        height: 1000,
      },
    },
    {
      id: "racks",
      image: {
        src: "/content/demo/gallery-racks-01.webp",
        alt: "Dumbbells arranged on a gym rack",
        width: 1280,
        height: 853,
      },
    },
    {
      id: "plates",
      image: {
        src: "/content/gallery/gym-3.webp",
        alt: "Abstract cyan placeholder for a plate photo",
        width: 1400,
        height: 1000,
      },
    },
    {
      id: "studio",
      image: {
        src: "/content/gallery/gym-4.webp",
        alt: "Abstract lavender placeholder for a studio photo",
        width: 1400,
        height: 1000,
      },
    },
    {
      id: "conditioning",
      image: {
        src: "/content/gallery/gym-5.webp",
        alt: "Abstract violet placeholder for a conditioning area photo",
        width: 1400,
        height: 1000,
      },
    },
    {
      id: "reception",
      image: {
        src: "/content/gallery/gym-6.webp",
        alt: "Abstract navy placeholder for a reception photo",
        width: 1400,
        height: 1000,
      },
    },
  ],

  faqs: [
    {
      question: "Do I need experience to start?",
      answer:
        "No. Most members start with a coached induction or a beginner programme. Tell us what you have done before and the coach will adapt the session.",
    },
    {
      question: "Can I try the gym before joining?",
      answer:
        "Yes. Book a free trial from the join page and we will confirm a time for your first session.",
    },
    {
      question: "What should I bring?",
      answer:
        "Training shoes, comfortable clothes and water. Bring a towel if you like, and hand wraps for boxing if you have them.",
    },
    {
      question: "Is there parking?",
      answer:
        "Sample content: describe the parking situation here. The template keeps this answer editable per gym.",
    },
    {
      question: "Can I pause or cancel my plan?",
      answer:
        "Sample content: explain your pause, cancellation and refund policy here. Keep it specific so members know where they stand.",
    },
  ],

  about: {
    title: "A gym for people who want to get better at the basics",
    intro:
      "Apex Demo Gym is sample content for this website template. Use this page to tell the story of the real gym, its coaches and the people who train there.",
    paragraphs: [
      "The best gym is the one you can reach, afford and keep using. That idea shapes the layout: a clear training floor, coaches who know your name, and a timetable that works around real life.",
      "This template was built for gyms that are already open. Replace this copy, the photos and the schedule with the gym’s real details, then run the config validation before launch.",
      "The demo data is intentionally fictional. No real member, coach, price or testimonial is represented here.",
    ],
    image: {
      src: "/content/about.webp",
      alt: "Abstract violet placeholder for a gym interior photo",
      width: 1400,
      height: 1000,
    },
  },

  leadForm: {
    redirectToWhatsApp: false,
    consent:
      "By sending this form, you agree that we can contact you about your trial or plan. We do not add you to marketing lists.",
    successTitle: "Request received.",
    successBody:
      "We’ll contact you on the number you gave us to confirm your session. If you need to change anything, reply to that message.",
    alreadyBody: "We already have a recent request from this number for the same option.",
    freeTrialLabel: "Free trial",
  },

  legal: {
    privacy: {
      title: "Privacy notice",
      intro:
        "This notice explains what Apex Demo Gym collects when you send the lead form, why we keep it and how to have it removed.",
      sections: [
        {
          title: "What we collect",
          paragraphs: [
            "When you send a form on this site we store your full name, phone number, an optional email address, the plan or free trial you selected, any message you write, and the date and time you sent it.",
          ],
          bullets: [
            "Full name",
            "Phone number",
            "Email address, only if you provide one",
            "Plan or free trial choice",
            "Message, only if you provide one",
            "Date and time of your request",
          ],
        },
        {
          title: "Why we keep it",
          paragraphs: [
            "We use these details to answer your request and arrange your trial or first session. We do not sell or share the data, and we do not add you to marketing lists.",
          ],
        },
        {
          title: "Who can see it",
          paragraphs: [
            "The lead list is stored in the gym’s own database. Only the gym team can access it, and exports require an admin token.",
          ],
        },
        {
          title: "How to have your details removed",
          paragraphs: [
            "Reply to the message we send you, or contact the gym using the phone number or email on the contact page, and ask us to delete your details. We will remove your record from the lead list.",
          ],
        },
      ],
    },
    terms: {
      title: "Terms of use",
      intro:
        "These terms cover this website and the demo content shown on it. They are sample wording for the template and should be reviewed for each gym.",
      sections: [
        {
          title: "Demo content",
          paragraphs: [
            "This deployment is a demo. The gym name, contact details, prices, trainers, testimonials and schedule are sample content unless the site owner has replaced them with confirmed information.",
          ],
        },
        {
          title: "Trials and enquiries",
          paragraphs: [
            "Sending a form does not create a membership or guarantee a place in a session. The gym will confirm availability and the terms of any trial or plan directly.",
          ],
        },
        {
          title: "Pricing and timetable",
          paragraphs: [
            "Plans, prices and class times can change. The version published on this site at the time of your enquiry is the version that applies until the gym confirms otherwise.",
          ],
        },
        {
          title: "Health and safety",
          paragraphs: [
            "Training carries a risk of injury. Tell your coach about injuries or medical conditions before a session and follow the instructions you are given in the gym.",
          ],
        },
        {
          title: "Contact",
          paragraphs: [
            "Questions about these terms can go to hello@apexdemo.example or the phone number on the contact page.",
          ],
        },
      ],
    },
  },

  seo: {
    title: "Apex Demo Gym — train with intent in Minna",
    description:
      "A sample gym website with programs, timetable, trainers, plans and free trial requests. Demo content for a configurable gym site template.",
    ogImage: {
      src: "/content/og.png",
      alt: "Apex Demo Gym sample site",
      width: 1200,
      height: 630,
    },
  },
} satisfies GymConfig;

export const gymConfig = rawConfig;

export default gymConfig;
