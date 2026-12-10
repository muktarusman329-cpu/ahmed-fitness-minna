"use client";

import Script from "next/script";
import { usePathname } from "next/navigation";

// Token-bearing and authenticated areas are excluded so a third-party script
// can never see reset/verification links or staff/member pages in its referrer
// or page-view data.
const PRIVATE_PREFIXES = [
  "/login",
  "/register",
  "/reset-password",
  "/forgot-password",
  "/verify-email",
  "/newsletter",
  "/admin",
  "/dashboard",
  "/account",
  "/membership",
  "/reception",
  "/trainer",
];

export function Analytics() {
  const src = process.env.NEXT_PUBLIC_ANALYTICS_SRC?.trim();
  const domain = process.env.NEXT_PUBLIC_ANALYTICS_DOMAIN?.trim();
  const pathname = usePathname();
  if (!src || !domain) return null;
  if (PRIVATE_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))) {
    return null;
  }

  return <Script defer data-domain={domain} src={src} strategy="afterInteractive" />;
}
