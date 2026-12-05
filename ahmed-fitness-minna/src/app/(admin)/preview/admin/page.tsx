import { PreviewLinks } from "@/app/skeleton-preview/preview-links";

export const dynamic = "force-dynamic";

export const metadata = { robots: { index: false, follow: false } };

const links = [
  { href: "/admin", label: "Dashboard" },
  { href: "/admin/attendance", label: "Attendance" },
  { href: "/admin/leads", label: "Leads" },
  { href: "/admin/members", label: "Members" },
  { href: "/admin/members/000000000000000000000000", label: "Member detail" },
  { href: "/admin/membership-plans", label: "Membership plans" },
  { href: "/admin/payments", label: "Payments" },
  { href: "/admin/profile", label: "Profile" },
  { href: "/admin/security", label: "Security" },
  { href: "/admin/settings", label: "Settings" },
  { href: "/admin/settings/branding", label: "Settings section" },
  { href: "/admin/staff", label: "Staff" },
  { href: "/admin/subscriptions", label: "Subscriptions" },
  { href: "/admin/trainers", label: "Trainers" },
];

export default function AdminPreviewPage() {
  return (
    <PreviewLinks
      title="Admin loading preview"
      description="Links stay inside the admin group, so the admin route loading boundaries are used. Unauthenticated visits redirect after the skeleton renders."
      groups={[{ title: "Admin", links }]}
    />
  );
}
