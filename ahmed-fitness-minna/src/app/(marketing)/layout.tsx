import type { ReactNode } from "react";
import { Analytics } from "@/components/Analytics";
import { DemoContentBanner } from "@/components/layout/DemoContentBanner";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { SkipLink } from "@/components/layout/SkipLink";
import "../homepage.css";
import "../pricing.css";
import { BackToTop } from "@/components/motion/BackToTop";
import { SiteEffects } from "@/components/motion/SiteEffects";
import { getWhatsAppHref } from "@/lib/site";
import { getContent } from "@/server/content";
import { getPageViewer } from "@/server/authz";

export default async function MarketingLayout({ children }: { children: ReactNode }) {
  // Read before the page body so the header is painted with the visitor's real state.
  // Every marketing route is dynamic, so this cannot be cached across visitors, and an
  // unreadable session only ever degrades to the signed-out links.
  const [content, viewer] = await Promise.all([
    getContent(),
    getPageViewer().catch(() => null),
  ]);
  const whatsappHref = getWhatsAppHref(
    content.contact.whatsappNumber,
    `Hi ${content.brand.shortName}, I have a question about the gym.`,
  );

  return (
    <>
      <SkipLink />
      <SiteHeader
        brand={content.brand}
        navigation={content.navigation}
        whatsappHref={whatsappHref}
        showJoin={content.leadForm.enabled}
        signedIn={Boolean(viewer)}
      />
      <main id="main" tabIndex={-1}>
        <DemoContentBanner />
        {children}
      </main>
      <SiteFooter />
      <BackToTop />
      <SiteEffects />
      <Analytics />
    </>
  );
}
