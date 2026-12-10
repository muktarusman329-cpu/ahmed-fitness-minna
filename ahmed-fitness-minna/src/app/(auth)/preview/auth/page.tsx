import { PreviewLinks } from "@/app/skeleton-preview/preview-links";

export const dynamic = "force-dynamic";

export const metadata = { robots: { index: false, follow: false } };

const links = [
  { href: "/login", label: "Sign in" },
  { href: "/register", label: "Register" },
  { href: "/forgot-password", label: "Forgot password" },
  { href: "/reset-password?token=preview", label: "Reset password" },
  { href: "/verify-email?token=preview", label: "Verify email" },
];

export default function AuthPreviewPage() {
  return (
    <PreviewLinks
      title="Auth loading preview"
      description="Links stay inside the auth layout, so the auth route loading boundaries are used."
      groups={[{ title: "Auth", links }]}
    />
  );
}
