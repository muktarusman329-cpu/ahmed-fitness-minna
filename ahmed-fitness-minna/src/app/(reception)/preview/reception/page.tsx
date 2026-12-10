import { PreviewLinks } from "@/app/skeleton-preview/preview-links";

export const dynamic = "force-dynamic";

export const metadata = { robots: { index: false, follow: false } };

const links = [
  { href: "/reception", label: "Reception desk" },
  { href: "/reception/profile", label: "Reception profile" },
];

export default function ReceptionPreviewPage() {
  return (
    <PreviewLinks
      title="Reception loading preview"
      description="Links stay inside the reception group, so the reception route loading boundaries are used. Unauthenticated visits redirect after the skeleton renders."
      groups={[{ title: "Reception", links }]}
    />
  );
}
