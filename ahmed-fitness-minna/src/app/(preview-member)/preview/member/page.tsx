import { PreviewLinks } from "@/app/skeleton-preview/preview-links";

export const dynamic = "force-dynamic";

export const metadata = { robots: { index: false, follow: false } };

const links = [
  { href: "/account", label: "Overview" },
  { href: "/account/access", label: "Access" },
  { href: "/account/profile", label: "Profile" },
  { href: "/account/security", label: "Security" },
  { href: "/account/training", label: "Training" },
  { href: "/membership", label: "Membership" },
  { href: "/membership/return?reference=preview", label: "Payment return" },
];

export default function MemberPreviewPage() {
  return (
    <PreviewLinks
      title="Member loading preview"
      description="Dev-only harness for the member loading boundaries. Unauthenticated visits redirect to sign in before the page boundary can suspend."
      groups={[{ title: "Member", links }]}
    />
  );
}
