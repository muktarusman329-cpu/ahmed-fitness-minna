import { PreviewLinks } from "@/app/skeleton-preview/preview-links";

export const dynamic = "force-dynamic";

export const metadata = { robots: { index: false, follow: false } };

const links = [
  { href: "/", label: "Home" },
  { href: "/about", label: "About" },
  { href: "/contact", label: "Contact" },
  { href: "/faq", label: "FAQ" },
  { href: "/gallery", label: "Gallery" },
  { href: "/join", label: "Join" },
  { href: "/pricing", label: "Pricing" },
  { href: "/privacy", label: "Privacy" },
  { href: "/terms", label: "Terms" },
  { href: "/programs", label: "Programs" },
  { href: "/programs/strength-foundations", label: "Program detail" },
  { href: "/schedule", label: "Schedule" },
  { href: "/trainers", label: "Trainers" },
  { href: "/trainers/ada", label: "Trainer detail" },
  { href: "/newsletter/confirm?token=preview", label: "Newsletter confirm" },
  { href: "/newsletter/unsubscribe?token=preview", label: "Newsletter unsubscribe" },
];

export default function MarketingPreviewPage() {
  return (
    <PreviewLinks
      title="Marketing loading preview"
      description="Links stay inside the marketing layout, so the marketing route loading boundaries are used."
      groups={[{ title: "Marketing", links }]}
    />
  );
}
