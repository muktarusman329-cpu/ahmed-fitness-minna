import Script from "next/script";

export function Analytics() {
  const src = process.env.NEXT_PUBLIC_ANALYTICS_SRC?.trim();
  const domain = process.env.NEXT_PUBLIC_ANALYTICS_DOMAIN?.trim();
  if (!src || !domain) return null;

  return <Script defer data-domain={domain} src={src} strategy="afterInteractive" />;
}
