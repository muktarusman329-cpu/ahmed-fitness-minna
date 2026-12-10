import { PreviewLinks } from "@/app/skeleton-preview/preview-links";

export const dynamic = "force-dynamic";

export const metadata = { robots: { index: false, follow: false } };

const links = [
  { href: "/trainer", label: "Dashboard" },
  { href: "/trainer/members", label: "Members" },
  { href: "/trainer/members/000000000000000000000000", label: "Member detail" },
  { href: "/trainer/profile", label: "Profile" },
  { href: "/trainer/training/plans", label: "Training plans" },
  { href: "/trainer/training/progress", label: "Training progress" },
  { href: "/trainer/training/schedule", label: "Training schedule" },
];

export default function TrainerPreviewPage() {
  return (
    <PreviewLinks
      title="Trainer loading preview"
      description="Links stay inside the trainer group, so the trainer route loading boundaries are used. Unauthenticated visits redirect after the skeleton renders."
      groups={[{ title: "Trainer", links }]}
    />
  );
}
